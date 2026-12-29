'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { loadConfig } = require('../scripts/lib/config.cjs');
const { CHECKPOINTS } = require('../scripts/lib/gates.cjs');
const schema = require('../schemas/config.schema.json');
const { makeProject } = require('./helpers.cjs');

const NAMES = Object.entries(CHECKPOINTS).flatMap(([name, { needs }]) => [name, ...needs.flatMap((need) => need.name ?? [])]);

function load(t, neverWaive) {
  const project = makeProject({ 'docs/ux-superpowers/config.json': { approvals: { neverWaive } } });
  t.after(project.cleanup);
  return loadConfig(project.root);
}

test('neverWaive allows the names of the checkpoints and their checks, and nothing else', () => {
  assert.deepEqual(schema.properties.approvals.properties.neverWaive.items.enum, NAMES);
});

test('every one of those names is accepted', (t) => {
  const { config, errors } = load(t, NAMES);
  assert.deepEqual(errors, []);
  assert.deepEqual(config.approvals.neverWaive, NAMES);
});

test('an unknown name makes the config invalid, and the error names it and the allowed ones', (t) => {
  for (const wrong of ['ux-verificaton', 'Design', '', 3]) {
    const { config, errors } = load(t, ['design', wrong]);
    assert.equal(errors.length, 1, String(wrong));
    assert.ok(errors[0].startsWith(`config.json: /approvals/neverWaive/1: ${JSON.stringify(wrong)} is not known`), errors[0]);
    for (const name of NAMES) assert.ok(errors[0].includes(`"${name}"`), `${name} is missing in: ${errors[0]}`);
    assert.deepEqual(config.approvals.neverWaive, []);
  }
});

test('a person signs the brief of a new product unless the config says otherwise', (t) => {
  const approvals = (own) => {
    const project = makeProject({ 'docs/ux-superpowers/config.json': { approvals: own } });
    t.after(project.cleanup);
    const { config, errors } = loadConfig(project.root);
    return [config.approvals.brief, errors.length];
  };
  assert.deepEqual(approvals({}), ['human', 0]);
  assert.deepEqual(approvals({ brief: 'agent' }), ['agent', 0]);
  assert.deepEqual(approvals({ brief: 'computed' }), ['human', 1]);
});
