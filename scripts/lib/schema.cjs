'use strict';

const { canonicalJson } = require('./hash.cjs');

// The part of JSON Schema that our schemas use. Anything else would be silently unchecked, so it throws.
const CHECKS = new Set([
  'type', 'required', 'properties', 'additionalProperties', 'items', 'enum', 'const', 'pattern', 'minLength', 'minItems',
  'allOf', 'if', 'then',
]);
const ANNOTATIONS = new Set(['$schema', '$id', 'title', 'description', 'x-ux-editorial']);

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const TYPES = {
  object: isObject,
  array: Array.isArray,
  string: (value) => typeof value === 'string',
  number: (value) => typeof value === 'number',
  integer: Number.isInteger,
  boolean: (value) => typeof value === 'boolean',
  null: (value) => value === null,
};

function assertSupported(schema) {
  if (!isObject(schema)) return;
  for (const keyword of Object.keys(schema)) {
    if (!CHECKS.has(keyword) && !ANNOTATIONS.has(keyword)) throw new Error(`unsupported schema keyword: ${keyword}`);
  }
  if (schema.type !== undefined && !Object.hasOwn(TYPES, schema.type)) {
    throw new Error(`unsupported schema type: ${schema.type}`);
  }
  for (const child of Object.values(schema.properties ?? {})) assertSupported(child);
  assertSupported(schema.items);
  for (const child of schema.allOf ?? []) assertSupported(child);
  for (const name of ['additionalProperties', 'if', 'then']) assertSupported(schema[name]);
}

/** True when the value meets the schema. */
function meets(schema, value) {
  const errors = [];
  check(schema, value, '', errors);
  return !errors.length;
}

function check(schema, value, at, errors) {
  const fail = (message, where = at) => errors.push(`${where || '/'}: ${message}`);
  // Plain values are compared directly: walking a deeply nested value would overflow the stack.
  const same = (other) =>
    other === value || (typeof other === 'object' && other !== null && canonicalJson(other) === canonicalJson(value));

  if (schema.type !== undefined && !TYPES[schema.type](value)) return fail(`must be of type ${schema.type}`);
  if (schema.const !== undefined && !same(schema.const)) fail(`must be ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.some(same)) {
    fail(`must be one of ${schema.enum.map((item) => JSON.stringify(item)).join(', ')}`);
  }

  if (typeof value === 'string') {
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) {
      fail(`must match ${schema.pattern}`);
    }
    if ([...value].length < schema.minLength) fail(`must have a length of at least ${schema.minLength}`);
  } else if (Array.isArray(value)) {
    if (value.length < schema.minItems) fail(`must have at least ${schema.minItems} items`);
    if (schema.items) value.forEach((item, i) => check(schema.items, item, `${at}/${i}`, errors));
  } else if (isObject(value)) {
    const properties = schema.properties ?? {};
    for (const name of schema.required ?? []) {
      if (!Object.hasOwn(value, name)) fail('is required', `${at}/${name}`);
    }
    for (const [name, item] of Object.entries(value)) {
      const child = Object.hasOwn(properties, name) ? properties[name] : schema.additionalProperties;
      if (child === false) fail('is not allowed', `${at}/${name}`);
      else if (isObject(child)) check(child, item, `${at}/${name}`, errors);
    }
  }
  for (const part of schema.allOf ?? []) check(part, value, at, errors);
  if (schema.if && schema.then && meets(schema.if, value)) check(schema.then, value, at, errors);
}

/** Messages such as "/nodes/0/id: must match ^[A-Z]+-". An empty list means the value is valid. */
function validate(schema, value) {
  assertSupported(schema);
  const errors = [];
  check(schema, value, '', errors);
  return errors;
}

module.exports = { validate };
