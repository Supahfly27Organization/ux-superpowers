'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { coversFor, deriveFeature, deriveProject } = require('../scripts/lib/derive.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { makeNode, nodesFile, AGENT } = require('./helpers.cjs');
const { NOW, LATER, CONFIG, exception, setup, approved, statuses, has } = require('./derive-helpers.cjs');

// ---- Waivers and exceptions

test('a waiver ends when it expires and when the content changes', (t) => {
  const { derive, checkpoint, decide, editNode, prove } = setup(t);
  decide('project', 'foundation');
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: '2026-12-28T15:00:00+02:00' });
  assert.equal(checkpoint('structure').status, 'waived');
  assert.deepEqual(checkpoint('structure').missing, []);
  assert.equal(checkpoint('structure', new Date('2026-12-28T13:00:00Z')).status, 'awaiting-approval');
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'draft');

  prove('ux-critique');
  prove('accessibility-design');
  decide('checkout', 'design');
  assert.equal(checkpoint('design').status, 'passed');
  assert.equal(checkpoint('design', new Date('2026-12-28T13:00:00Z')).status, 'blocked');

  editNode('screens.json', 'SCR-pay-aaaa', { title: 'Changed' });
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
  assert.equal(checkpoint('design').status, 'blocked');
});

test('only a person can waive', (t) => {
  const { checkpoint, decide, write } = setup(t);
  write(CONFIG, { approvals: { structure: 'agent' } });
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER, approver: AGENT });
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
});

test('a waiver of rejected content must name the rejection', (t) => {
  const { checkpoint, decide } = setup(t);
  const rejection = decide('checkout', 'structure', { decision: 'reject', reason: 'No' });
  const waiver = { decision: 'waive', reason: 'demo', expires: LATER };
  decide('checkout', 'structure', waiver);
  assert.equal(checkpoint('structure').status, 'rejected');
  decide('checkout', 'structure', { ...waiver, supersedes: [rejection] });
  assert.equal(checkpoint('structure').status, 'waived');
});

test('a waiver does not unblock a checkpoint whose predecessor is open', (t) => {
  const { checkpoint, decide } = setup(t);
  decide('checkout', 'design', { decision: 'waive', reason: 'demo', expires: LATER });
  assert.equal(checkpoint('design').status, 'blocked');
});

test('an expired emergency exception reopens verified', (t) => {
  const { derive, decide } = setup(t, { changeType: 'emergency' });
  assert.equal(derive().checkpoints.verified.status, 'open');
  assert.deepEqual(derive().owed, []);
  decide('checkout', 'verified', exception);
  assert.deepEqual(statuses(derive()),
    { brief: 'not-applicable', structure: 'not-applicable', design: 'not-applicable', handoff: 'not-applicable',
      verified: 'waived' });
  assert.deepEqual(derive().owed, ['engineering-tests', 'frontend-review', 'ux-verification']);
  const expired = derive(new Date('2026-12-29T00:00:00Z'));
  assert.equal(expired.checkpoints.verified.status, 'open');
  assert.equal(expired.checkpoints.verified.missing.length, 3);
  assert.deepEqual(expired.problems, []);
});

test('an exception is not bound to content, needs a person, and helps only an emergency', (t) => {
  const emergency = setup(t, { changeType: 'emergency' });
  emergency.decide('checkout', 'verified', { ...exception, approver: AGENT });
  assert.equal(emergency.checkpoint('verified').status, 'open');
  emergency.decide('checkout', 'verified', { ...exception, covers: { 'SCR-pay-aaaa': { own: 'old', deps: {} } } });
  assert.equal(emergency.checkpoint('verified').status, 'waived');
  assert.deepEqual(emergency.derive().problems, []);

  const normal = setup(t);
  normal.passUpTo('handoff');
  normal.decide('checkout', 'verified', exception);
  assert.equal(normal.checkpoint('verified').status, 'open');
  assert.deepEqual(normal.derive().owed, []);
});

// ---- Types of change

test('a bug fix needs only engineering-tests', (t) => {
  for (const changeType of ['bugfix', 'refactor']) {
    const { derive, prove, write, find } = setup(t, { changeType });
    assert.equal(derive().checkpoints.verified.status, 'open');
    assert.equal(derive().checkpoints.verified.missing.length, 1);
    prove('engineering-tests', { covers: {} });
    assert.deepEqual(statuses(derive()),
      { brief: 'not-applicable', structure: 'not-applicable', design: 'not-applicable', handoff: 'not-applicable',
        verified: 'passed' });
    find();
    assert.equal(derive().checkpoints.verified.status, 'open');
    find({ status: 'fixed' });
    write('src/PayForm.tsx', 'changed');
    assert.equal(derive().checkpoints.verified.status, 'stale');
  }
});

test('a bug fix in an approved component also needs ux-verification', (t) => {
  const { root, checkpoint, addNodes, decide, prove, edit, editNode } = setup(t, { changeType: 'bugfix' });
  fs.rmSync(path.join(root, 'docs/ux-superpowers/features/checkout/handoff.json'));
  // Not a component file, so only the source globs decide.
  prove('engineering-tests', { covers: {}, sources: { 'prototype/pay.html': hashFile(path.join(root, 'prototype/pay.html')) } });
  addNodes('components.json', [makeNode('PCMP-button-aaaa', [], { files: ['src/PayForm.tsx'] })], 'project');
  assert.equal(checkpoint('verified').status, 'passed');
  decide('project', 'foundation');
  assert.equal(checkpoint('verified').status, 'open');
  has(checkpoint('verified').missing, /ux-verification/);
  editNode('components.json', 'PCMP-button-aaaa', { title: 'Changed' }, 'project');
  assert.equal(checkpoint('verified').status, 'open');
  edit('feature.json', (data) => { data.sources = ['api/**']; });
  assert.equal(checkpoint('verified').status, 'passed');
});

test('a component in the bug fix itself needs no matching source glob', (t) => {
  const { checkpoint, decide, prove, edit } = setup(t, { changeType: 'bugfix' });
  edit('feature.json', (data) => { data.sources = []; });
  decide('checkout', 'handoff');
  prove('engineering-tests');
  assert.equal(checkpoint('verified').status, 'open');
  prove('ux-verification');
  assert.equal(checkpoint('verified').status, 'passed');
});

test('an audit has every checkpoint not-applicable', (t) => {
  const { derive } = setup(t, { changeType: 'audit' });
  for (const checkpoint of Object.values(derive().checkpoints)) {
    assert.deepEqual(checkpoint, { status: 'not-applicable', gates: {}, missing: [], needs: [] });
  }
});

// ---- Robustness

test('while a file is invalid nothing is passed and missing names the file', (t) => {
  const { derive, write, dir } = approved(t);
  write(`${dir}/extra.json`, '{');
  assert.deepEqual(statuses(derive()),
    { brief: 'not-applicable', structure: 'open', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
  has(derive().checkpoints.structure.missing, /extra\.json/);
});

test('a bug fix with an invalid artifact needs ux-verification, and with an invalid finding it is open', (t) => {
  const { checkpoint, write, dir, prove } = setup(t, { changeType: 'bugfix' });
  prove('engineering-tests');
  assert.equal(checkpoint('verified').status, 'passed');
  // The file may hold an approved component.
  write(`${dir}/extra.json`, '{');
  assert.equal(checkpoint('verified').status, 'open');
  prove('ux-verification');
  assert.equal(checkpoint('verified').status, 'passed');
  write(`${dir}/findings/m1-000000000000.json`, '{');
  assert.equal(checkpoint('verified').status, 'open');
  has(checkpoint('verified').missing, /m1-000000000000\.json/);
});

test('a dependency on a deleted node makes the dependent suspect and adds "missing dependency" to problems', (t) => {
  const { derive, removeNode, decide } = approved(t);
  removeNode('screens.json', 'FLOW-pay-aaaa');
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'suspect');
  has(derive().problems, /missing dependency/, /SCR-pay-aaaa/, /FLOW-pay-aaaa/);
  decide('checkout', 'structure');
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'suspect');
  assert.notEqual(derive().checkpoints.structure.status, 'passed');
});

test('a deleted node makes its checkpoint stale until the checkpoint is approved again', (t) => {
  const { derive, addNodes, removeNode, passUpTo, decide } = setup(t);
  addNodes('screens.json', [makeNode('SCR-extra-aaaa', ['FLOW-pay-aaaa', 'CMP-button-aaaa'])]);
  passUpTo('verified');
  assert.equal(derive().checkpoints.structure.status, 'passed');
  removeNode('screens.json', 'SCR-extra-aaaa');
  assert.equal(derive().checkpoints.structure.status, 'stale');
  has(derive().problems, /SCR-extra-aaaa/, /structure/);
  has(derive().checkpoints.structure.missing, /SCR-extra-aaaa/);
  decide('checkout', 'structure');
  assert.equal(derive().checkpoints.structure.status, 'passed');
  assert.deepEqual(derive().problems, []);
});

test('a node that moved to another checkpoint counts as removed from the first', (t) => {
  const { checkpoint, addNodes, editNode, passUpTo } = setup(t);
  addNodes('requirements.json', [makeNode('US-extra-aaaa')]);
  passUpTo('structure');
  editNode('requirements.json', 'US-extra-aaaa', { kind: 'API' });
  assert.equal(checkpoint('structure').status, 'stale');
  has(checkpoint('structure').missing, /US-extra-aaaa/);
});

test('a dependency cycle is reported in problems and derive returns', (t) => {
  const { derive, editNode, decide } = setup(t);
  editNode('requirements.json', 'REQ-pay-aaaa', { deps: ['FLOW-pay-aaaa'] });
  editNode('components.json', 'CMP-button-aaaa', { deps: ['CMP-button-aaaa'] }, 'project');
  decide('project', 'foundation');
  decide('checkout', 'structure');
  const status = derive();
  assert.equal(status.problems.filter((entry) => /cycle/.test(entry)).length, 2);
  has(status.problems, /cycle/, /REQ-pay-aaaa/, /US-pay-aaaa/, /FLOW-pay-aaaa/);
  for (const id of ['REQ-pay-aaaa', 'US-pay-aaaa', 'FLOW-pay-aaaa', 'SCR-pay-aaaa', 'CMP-button-aaaa']) {
    assert.equal(status.nodes[id], 'held', id);
  }
  assert.notEqual(status.checkpoints.structure.status, 'passed');
});

test('a duplicate ID in two files is reported in problems', (t) => {
  const { derive, write, dir } = approved(t);
  write(`${dir}/zz.json`, nodesFile(makeNode('SCR-pay-aaaa', [], { title: 'Copy' })));
  has(derive().problems, /SCR-pay-aaaa/, /screens\.json/, /zz\.json/);
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'held');
  assert.notEqual(derive().checkpoints.structure.status, 'passed');
});

test('a node that no checkpoint covers is reported', (t) => {
  const { derive, addNodes } = approved(t);
  addNodes('components.json', [makeNode('SCR-stray-aaaa')], 'project');
  has(derive().problems, /SCR-stray-aaaa/, /components\.json/);
});

test('a long chain does not exhaust the stack', (t) => {
  const { derive, write, dir } = setup(t);
  const ids = Array.from({ length: 20_000 }, (_, i) => `US-n${i}-aaaa`);
  write(`${dir}/long.json`, nodesFile(...ids.map((id, i) => makeNode(id, i ? [ids[i - 1]] : ['REQ-pay-aaaa']))));
  assert.equal(derive().nodes[ids.at(-1)], 'draft');
});

test('missing projects, features and broken feature files give a status and no approval', (t) => {
  const { root, derive, write, dir } = approved(t);
  for (const [where, slug] of [[root, 'nope'], [root, '../project'], [root, 'project'], [root, undefined], [path.join(root, 'no'), 'x']]) {
    const status = deriveFeature(where, slug);
    assert.ok(status.invalid.length > 0);
    assert.deepEqual(Object.keys(status.checkpoints), ['brief', 'structure', 'design', 'handoff', 'verified']);
    assert.ok(Object.values(status.checkpoints).every((c) => !['passed', 'not-applicable'].includes(c.status)));
  }
  write(`${dir}/feature.json`, '{"changeType": "audit"}');
  assert.ok(Object.values(derive().checkpoints).every((c) => !['passed', 'not-applicable'].includes(c.status)));
});

// ---- Digest, project and covers

test('the digest depends on the status only', (t) => {
  const { derive, editNode, write } = approved(t);
  const { digest } = derive();
  assert.match(digest, /^[0-9a-f]{12}$/);
  assert.equal(derive(new Date('2027-06-01T00:00:00Z')).digest, digest);
  editNode('screens.json', 'SCR-pay-aaaa', { notes: 'editorial' });
  assert.equal(derive().digest, digest);
  write('src/PayForm.tsx', 'changed');
  assert.notEqual(derive().digest, digest);
});

test('deriveProject has only the foundation, which covers contracts too', (t) => {
  const { root, decide, addNodes, removeNode } = setup(t);
  const project = () => deriveProject(root, { now: NOW });
  addNodes('components.json', [makeNode('PCMP-button-aaaa'), makeNode('API-pay-aaaa')], 'project');
  assert.deepEqual(Object.keys(project()).sort(), Object.keys(deriveFeature(root, 'checkout')).sort());
  assert.equal(project().feature, 'project');
  assert.deepEqual(statuses(project()), { foundation: 'awaiting-approval' });
  decide('project', 'foundation');
  assert.deepEqual(project().checkpoints.foundation, { status: 'passed', gates: { F0: true }, missing: [], needs: [] });
  removeNode('components.json', 'API-pay-aaaa', 'project');
  assert.equal(project().checkpoints.foundation.status, 'stale');
});

test('the foundation is not-applicable when nothing is covered, but not when a file is broken', (t) => {
  const { root, write } = setup(t);
  const project = () => deriveProject(root, { now: NOW });
  for (const name of ['tokens.json', 'components.json', 'frontend-architecture.md']) {
    fs.rmSync(path.join(root, 'docs/ux-superpowers/project', name));
  }
  assert.deepEqual(statuses(project()), { foundation: 'not-applicable' });
  assert.deepEqual(project().problems, []);
  write('docs/ux-superpowers/project/tokens.json', '{');
  assert.deepEqual(statuses(project()), { foundation: 'open' });
});

test('coversFor returns the nodes a checkpoint covers now, in the form a decision stores', (t) => {
  const { root } = setup(t);
  const ids = (owner, checkpoint) => Object.keys(coversFor(root, owner, checkpoint)).sort();
  assert.deepEqual(ids('checkout', 'structure'), [
    'DOC-blueprint-aaaa', 'DOC-brief-aaaa', 'FLOW-pay-aaaa', 'REQ-pay-aaaa', 'SCR-pay-aaaa', 'US-pay-aaaa',
  ]);
  assert.deepEqual(ids('checkout', 'design'), ['CMP-payform-aaaa', 'PROTO-pay-aaaa']);
  assert.deepEqual(ids('checkout', 'handoff'), ['AC-pay-aaaa', 'PCMP-payform-aaaa']);
  assert.deepEqual(ids('project', 'foundation'), ['CMP-button-aaaa', 'DOC-frontend-architecture-root', 'TOK-color-aaaa']);
  assert.deepEqual(coversFor(root, 'checkout', 'verified'), {
    ...coversFor(root, 'checkout', 'handoff'),
    'file:src/PayForm.tsx': { own: hashFile(path.join(root, 'src/PayForm.tsx')), deps: {} },
  });
  for (const [owner, checkpoint] of [['checkout', 'foundation'], ['project', 'verified'], ['project', 'design'],
    ['checkout', 'typo'], ['nope', 'structure']]) {
    assert.deepEqual(ids(owner, checkpoint), []);
  }
  const { own, deps } = coversFor(root, 'project', 'foundation')['CMP-button-aaaa'];
  assert.match(own, /^[0-9a-f]{64}$/);
  assert.deepEqual(deps, { 'TOK-color-aaaa': coversFor(root, 'project', 'foundation')['TOK-color-aaaa'].own });
});
