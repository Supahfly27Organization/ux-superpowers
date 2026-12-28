'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validate } = require('../scripts/lib/schema.cjs');

const load = (name) => require(`../schemas/${name}.schema.json`);

test('an unsupported keyword is a programming error', () => assert.throws(() => validate({ oneOf: [] }, 1), /oneOf/));

test('an unsupported keyword is found even where the value never reaches it', () => {
  assert.throws(() => validate({ properties: { a: { maximum: 1 } } }, {}), /maximum/);
  assert.throws(() => validate({ items: { anyOf: [] } }, []), /anyOf/);
  assert.throws(() => validate({ additionalProperties: { format: 'uri' } }, {}), /format/);
});

test('annotations are allowed', () => {
  const schema = { $schema: 's', $id: 'i', title: 't', description: 'd', 'x-ux-editorial': true };
  assert.deepEqual(validate(schema, 1), []);
});

test('errors name the exact location', () =>
  assert.deepEqual(validate({ type: 'object', required: ['id'] }, {}), ['/id: is required']));

test('errors inside arrays carry the index', () => {
  const schema = {
    properties: { nodes: { items: { properties: { id: { pattern: '^[A-Z]+-' } } } } },
  };
  assert.deepEqual(validate(schema, { nodes: [{ id: 'x' }] }), ['/nodes/0/id: must match ^[A-Z]+-']);
});

test('each keyword rejects a wrong value', () => {
  const cases = [
    [{ type: 'object' }, [], '/: must be of type object'],
    [{ type: 'array' }, {}, '/: must be of type array'],
    [{ type: 'string' }, null, '/: must be of type string'],
    [{ type: 'integer' }, 1.5, '/: must be of type integer'],
    [{ type: 'boolean' }, 'true', '/: must be of type boolean'],
    [{ enum: ['a', 'b'] }, 'c', '/: must be one of "a", "b"'],
    [{ const: 'a' }, 'b', '/: must be "a"'],
    [{ minLength: 2 }, 'a', '/: must have a length of at least 2'],
    [{ minItems: 1 }, [], '/: must have at least 1 items'],
    [{ additionalProperties: false }, { x: 1 }, '/x: is not allowed'],
    [{ additionalProperties: { type: 'string' } }, { x: 1 }, '/x: must be of type string'],
  ];
  for (const [schema, value, message] of cases) assert.deepEqual(validate(schema, value), [message]);
});

test('property names that exist on every object are treated as ordinary names', () => {
  assert.deepEqual(validate({ required: ['constructor'] }, {}), ['/constructor: is required']);
  assert.deepEqual(validate({ properties: {}, additionalProperties: false }, { toString: 1 }), [
    '/toString: is not allowed',
  ]);
});

test('a nodes file accepts extra node fields and checks the known ones', () => {
  const node = { id: 'SCR-pay-k7q2', kind: 'SCR', title: 'Pay', deps: [], layout: 'two columns', notes: 'x' };
  assert.deepEqual(validate(load('nodes'), { schema: 'ux/nodes@1', nodes: [node] }), []);

  const bad = { ...node, id: 'SCR-pay', files: [1], outOfScope: 'yes' };
  const errors = validate(load('nodes'), { schema: 'ux/nodes@1', nodes: [bad] });
  assert.deepEqual(errors.map((e) => e.split(':')[0]).sort(), [
    '/nodes/0/files/0',
    '/nodes/0/id',
    '/nodes/0/outOfScope',
  ]);
});

test('the editorial node fields are marked in the nodes schema', () => {
  const { properties } = load('nodes').properties.nodes.items;
  const editorial = Object.keys(properties).filter((name) => properties[name]['x-ux-editorial'] === true);
  assert.deepEqual(editorial.sort(), ['comment', 'notes', 'rationale']);
});

test('if and then check only the values that the condition describes', () => {
  const isA = { properties: { kind: { const: 'A' } }, required: ['kind'] };
  const schema = { allOf: [{ if: isA, then: { required: ['size'] } }, { required: ['kind'] }] };
  assert.deepEqual(validate(schema, { kind: 'A' }), ['/size: is required']);
  assert.deepEqual(validate(schema, { kind: 'A', size: 1 }), []);
  assert.deepEqual(validate(schema, { kind: 'B' }), []);
  assert.deepEqual(validate(schema, {}), ['/kind: is required']);
  // An unsupported keyword is found in every branch.
  for (const bad of [{ if: { not: {} } }, { then: { not: {} } }]) {
    assert.throws(() => validate({ allOf: [bad] }, {}), /not/);
  }
});

test('navigation, wireframes and texts have fields of their own', () => {
  const errorsFor = (kind, fields) => validate(load('nodes'),
    { schema: 'ux/nodes@1', nodes: [{ id: `${kind}-pay-aaaa`, kind, title: 'x', deps: [], ...fields }] })
    .map((error) => error.replace('/nodes/0', ''));
  const item = { label: 'Orders', target: 'SCR-orders-aaaa', roles: ['buyer'] };
  assert.deepEqual(errorsFor('NAV', { items: [item] }), []);
  assert.deepEqual(errorsFor('NAV', {}), ['/items: is required']);
  assert.deepEqual(errorsFor('NAV', { items: [{ ...item, label: '', roles: 'buyer' }, { label: 'Help' }] }), [
    '/items/0/label: must have a length of at least 1', '/items/0/roles: must be of type array',
    '/items/1/target: is required', '/items/1/roles: is required',
  ]);
  assert.deepEqual(errorsFor('WIRE', { files: ['wireframes/pay.html'] }), []);
  assert.deepEqual(errorsFor('WIRE', {}), ['/files: is required']);
  assert.deepEqual(errorsFor('WIRE', { files: [] }), ['/files: must have at least 1 items']);
  assert.deepEqual(errorsFor('COPY', { strings: { pay: { text: 'Pay', note: 'The button', max: 12 }, title: { text: 'Pay' } } }), []);
  // An empty text is for lint to find. Here it would make the whole file unusable.
  assert.deepEqual(errorsFor('COPY', { strings: { pay: { text: '' } } }), []);
  assert.deepEqual(errorsFor('COPY', {}), ['/strings: is required']);
  assert.deepEqual(errorsFor('COPY', { strings: { pay: 'Pay', title: { max: '12' } } }), [
    '/strings/pay: must be of type object', '/strings/title/text: is required', '/strings/title/max: must be of type integer',
  ]);
  // Other kinds may use these names as they like.
  assert.deepEqual(errorsFor('CMP', { items: 3, strings: 'x' }), []);
});

test('a feature file lists its sources and documents', () => {
  const feature = {
    schema: 'ux/feature@1',
    slug: 'checkout',
    title: 'Checkout',
    changeType: 'feature',
    sources: ['src/checkout/**'],
    documents: [{ id: 'DOC-brief-k7q2', kind: 'brief', path: 'brief.md', deps: [] }],
  };
  assert.deepEqual(validate(load('feature'), feature), []);
  assert.equal(validate(load('feature'), { ...feature, changeType: 'hotfix' }).length, 1);
  assert.deepEqual(validate(load('feature'), { ...feature, documents: [{}] }), [
    '/documents/0/id: is required',
    '/documents/0/kind: is required',
    '/documents/0/path: is required',
    '/documents/0/deps: is required',
  ]);
});

test('the project scope cannot be the slug of a feature', () => {
  const slug = (value) => validate(load('feature').properties.slug, value);
  for (const bad of ['project', 'Not a slug', '../x', 'a_b']) assert.equal(slug(bad).length, 1, bad);
  for (const good of ['checkout', 'project-settings', 'my-project', 'v2']) assert.deepEqual(slug(good), [], good);
});

test('a waiver can name every type of work, and the project', () => {
  assert.deepEqual(load('decision').properties.changeType.enum, ['project', ...load('feature').properties.changeType.enum]);
});
