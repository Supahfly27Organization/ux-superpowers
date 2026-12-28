'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { coversFor, deriveFeature, deriveProject } = require('../scripts/lib/derive.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { makeFeature, makeApprovedFeature, makeNode, nodesFile, AGENT } = require('./helpers.cjs');

const NOW = new Date('2026-12-28T12:00:00Z');
const LATER = '2027-01-31T00:00:00Z';
const CONFIG = 'docs/ux-superpowers/config.json';

/** Adds `derive`, `checkpoint` and `byStatus` to a feature from the helpers. */
function observe(t, feature) {
  t.after(feature.cleanup);
  const derive = (now = NOW, slug = feature.slug) => deriveFeature(feature.root, slug, { now });
  const checkpoint = (name, now) => derive(now).checkpoints[name];
  const byStatus = (label) =>
    Object.entries(derive().nodes).filter(([, status]) => status === label).map(([id]) => id).sort();
  return { ...feature, derive, checkpoint, byStatus };
}
const setup = (t, options) => observe(t, makeFeature(options));
const approved = (t, options) => observe(t, makeApprovedFeature(options));

const statuses = (status) => Object.fromEntries(Object.entries(status.checkpoints).map(([name, c]) => [name, c.status]));
const has = (list, ...patterns) =>
  assert.ok(list.some((entry) => patterns.every((p) => p.test(entry))), `${patterns} not in ${JSON.stringify(list, null, 1)}`);

/** The two chains of the worked example, all approved, sharing one project button. */
function twoChains(t) {
  const feature = setup(t);
  const { write, dir, root, decide } = feature;
  const chain = (name) => {
    const [req, us, flow, scr, ac] = ['REQ', 'US', 'FLOW', 'SCR', 'AC'].map((kind) => `${kind}-${name}-aaaa`);
    return [
      makeNode(req), makeNode(us, [req]), makeNode(flow, [us]), makeNode(scr, [flow, 'CMP-button-aaaa']),
      makeNode(ac, [req, scr]),
    ];
  };
  for (const name of ['requirements', 'design', 'handoff']) fs.rmSync(path.join(root, dir, `${name}.json`));
  write(`${dir}/screens.json`, nodesFile(...chain('pay'), ...chain('addr')));
  for (const [owner, name] of [['project', 'foundation'], ['checkout', 'structure'], ['checkout', 'handoff']]) {
    decide(owner, name);
  }
  return feature;
}

// ---- Invalidation

test('the worked example: only what reads the change is reopened', (t) => {
  const { byStatus, derive, editNode, decide, root } = twoChains(t);
  const edit = (id, title = 'Changed') => editNode('screens.json', id, { title });
  const addressNodes = ['REQ', 'US', 'FLOW', 'SCR', 'AC'].map((kind) => `${kind}-addr-aaaa`);
  const approve = (checkpoint, ...ids) => {
    const covers = coversFor(root, 'checkout', checkpoint);
    decide('checkout', checkpoint, { covers: Object.fromEntries(ids.map((id) => [id, covers[id]])) });
  };
  assert.equal(byStatus('approved').length, Object.keys(derive().nodes).length);

  edit('REQ-pay-aaaa');
  assert.deepEqual(byStatus('changed'), ['REQ-pay-aaaa']);
  assert.deepEqual(byStatus('suspect'), ['AC-pay-aaaa', 'US-pay-aaaa']);
  assert.deepEqual(byStatus('held'), ['FLOW-pay-aaaa', 'SCR-pay-aaaa']);
  assert.ok(addressNodes.every((id) => derive().nodes[id] === 'approved'));

  edit('US-pay-aaaa');
  approve('structure', 'REQ-pay-aaaa', 'US-pay-aaaa');
  assert.deepEqual(byStatus('suspect'), ['AC-pay-aaaa', 'FLOW-pay-aaaa']);
  assert.deepEqual(byStatus('held'), ['SCR-pay-aaaa']);

  approve('structure', 'FLOW-pay-aaaa');
  approve('handoff', 'AC-pay-aaaa');
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'approved');
  assert.equal(byStatus('approved').length, Object.keys(derive().nodes).length);
});

test('a changed shared component makes both screens suspect and holds what follows', (t) => {
  const { byStatus, editNode } = twoChains(t);
  editNode('components.json', 'CMP-button-aaaa', { title: 'Changed' }, 'project');
  assert.deepEqual(byStatus('changed'), ['CMP-button-aaaa']);
  assert.deepEqual(byStatus('suspect'), ['SCR-addr-aaaa', 'SCR-pay-aaaa']);
  assert.deepEqual(byStatus('held'), ['AC-addr-aaaa', 'AC-pay-aaaa']);
});

test('content that returns to an approved version is approved again, whatever the order of decisions', (t) => {
  const { derive, editNode, decide } = approved(t);
  editNode('screens.json', 'SCR-pay-aaaa', { title: 'B' });
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'changed');
  decide('checkout', 'structure');
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'approved');
  editNode('screens.json', 'SCR-pay-aaaa', { title: 'SCR-pay-aaaa' });
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'approved');
});

test('an approval whose dependencies also match is preferred over one that matches only the content', (t) => {
  const { derive, editNode, decide } = approved(t);
  editNode('requirements.json', 'REQ-pay-aaaa', { title: 'B' });
  decide('checkout', 'structure', { at: '2026-11-01T00:00:00Z' });
  assert.equal(derive().nodes['US-pay-aaaa'], 'approved');
});

test('a screen may depend on a component of its own feature without waiting for the design', (t) => {
  const { derive, editNode, decide } = setup(t);
  editNode('design.json', 'CMP-payform-aaaa', { deps: ['CMP-button-aaaa'] });
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'CMP-payform-aaaa'] });
  decide('project', 'foundation');
  decide('checkout', 'structure');
  assert.equal(derive().nodes['CMP-payform-aaaa'], 'draft');
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'approved');
  assert.equal(derive().checkpoints.structure.status, 'passed');
  editNode('design.json', 'CMP-payform-aaaa', { title: 'Changed' });
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'suspect');
});

test('an unapproved item is not hidden behind a component of a later checkpoint', (t) => {
  const { root, derive, addNodes, editNode, decide } = setup(t);
  addNodes('requirements.json', [makeNode('REQ-new-aaaa')]);
  editNode('design.json', 'CMP-payform-aaaa', { deps: ['REQ-new-aaaa'] });
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'CMP-payform-aaaa'] });
  decide('project', 'foundation');
  const covers = coversFor(root, 'checkout', 'structure');
  delete covers['REQ-new-aaaa'];
  decide('checkout', 'structure', { covers });
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'held');
});

test('a dependency added to a document makes it suspect', (t) => {
  const { derive, edit } = approved(t);
  edit('feature.json', (data) => { data.documents[1].deps.push('REQ-pay-aaaa'); });
  assert.equal(derive().nodes['DOC-blueprint-aaaa'], 'suspect');
});

// ---- Decisions

test('a rejection beats an approval of equal hashes, whichever is newer', (t) => {
  for (const at of ['2026-11-01T00:00:00Z', '2026-12-20T00:00:00Z']) {
    const { derive, decide, editNode } = approved(t);
    decide('checkout', 'structure', { decision: 'reject', reason: 'No error state', at });
    assert.equal(derive().nodes['SCR-pay-aaaa'], 'rejected');
    assert.equal(derive().checkpoints.structure.status, 'rejected');
    has(derive().checkpoints.structure.missing, /SCR-pay-aaaa/, /No error state/);
    editNode('screens.json', 'SCR-pay-aaaa', { title: 'With an error state' });
    assert.equal(derive().nodes['SCR-pay-aaaa'], 'changed');
  }
});

test('only a human approval that names the rejection overrides it', (t) => {
  const { derive, decide } = setup(t);
  decide('project', 'foundation');
  const rejection = decide('checkout', 'structure', { decision: 'reject', reason: 'No' });
  decide('checkout', 'structure', { supersedes: ['other.json'] });
  assert.equal(derive().checkpoints.structure.status, 'rejected');
  decide('checkout', 'structure', { supersedes: [rejection] });
  assert.equal(derive().checkpoints.structure.status, 'passed');
});

test('an agent approval cannot override a rejection, even where agents may approve', (t) => {
  const { checkpoint, decide, passUpTo } = setup(t);
  passUpTo('design');
  const rejection = decide('checkout', 'handoff', { decision: 'reject', reason: 'No', approver: AGENT });
  decide('checkout', 'handoff', { approver: AGENT, supersedes: [rejection] });
  assert.equal(checkpoint('handoff').status, 'rejected');
  decide('checkout', 'handoff', { supersedes: [rejection] });
  assert.equal(checkpoint('handoff').status, 'passed');
});

test('an approval counts only when the approver satisfies the policy', (t) => {
  const { checkpoint, decide, write, passUpTo } = setup(t);
  decide('project', 'foundation');
  decide('checkout', 'structure', { approver: AGENT });
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
  write(CONFIG, { approvals: { structure: 'agent', handoff: 'human' } });
  assert.equal(checkpoint('structure').status, 'passed');
  passUpTo('handoff');
  assert.equal(checkpoint('handoff').status, 'awaiting-approval');
  write(CONFIG, { approvals: { handoff: 'agent' } });
  assert.equal(checkpoint('handoff').status, 'passed');
});

test('automation never approves', (t) => {
  const { checkpoint, decide, passUpTo } = setup(t);
  passUpTo('design');
  decide('checkout', 'handoff', { approver: { ...AGENT, type: 'automation' } });
  assert.equal(checkpoint('handoff').status, 'awaiting-approval');
});

test('with a broken configuration only people can approve, because the policy is unknown', (t) => {
  const { derive, write } = approved(t);
  assert.equal(derive().checkpoints.handoff.status, 'passed');
  write(CONFIG, '{"approvals": {"handof": "human"}}');
  assert.equal(derive().checkpoints.handoff.status, 'awaiting-approval');
  has(derive().problems, /config\.json/, /handof/);
});

test('the foundation always needs a person', (t) => {
  const { root, decide, write } = setup(t);
  write(CONFIG, { approvals: { structure: 'agent', design: 'agent', handoff: 'agent' } });
  decide('project', 'foundation', { approver: AGENT });
  assert.equal(deriveProject(root, { now: NOW }).checkpoints.foundation.status, 'awaiting-approval');
});

test('an approval covers only the nodes of its own checkpoint', (t) => {
  const { root, derive, decide } = setup(t);
  decide('project', 'foundation');
  const covers = { ...coversFor(root, 'checkout', 'structure'), ...coversFor(root, 'checkout', 'design') };
  decide('checkout', 'structure', { covers });
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'approved');
  assert.equal(derive().nodes['PROTO-pay-aaaa'], 'draft');
  assert.equal(derive().checkpoints.structure.status, 'passed');
});

test('a record of another feature or level is invalid and approves nothing', (t) => {
  const { derive, decide } = setup(t);
  decide('project', 'foundation');
  const file = decide('checkout', 'structure', { feature: 'refund' });
  assert.equal(derive().nodes['REQ-pay-aaaa'], 'draft');
  assert.ok(derive().invalid.some((entry) => entry.file.endsWith(file) && /refund/.test(entry.message)));
});

test('a project approval inside a feature folder is invalid', (t) => {
  const { root, derive, decide } = setup(t);
  const file = decide('checkout', 'foundation', { covers: coversFor(root, 'project', 'foundation') });
  assert.equal(derive().nodes['CMP-button-aaaa'], 'draft');
  assert.ok(derive().invalid.some((entry) => entry.file.endsWith(file)));
});

test('a rejection that was edited afterwards keeps everything from passing', (t) => {
  const { dir, derive, decide, read, write } = approved(t);
  const file = `${dir}/decisions/${decide('checkout', 'design', { decision: 'reject', reason: 'No' })}`;
  write(file, read(file).replace('"reject"', '"approve"'));
  assert.deepEqual(derive().invalid.map((entry) => entry.file), [file]);
  assert.notEqual(derive().checkpoints.design.status, 'passed');
  has(derive().checkpoints.structure.missing, new RegExp(path.basename(file)));
});

// ---- Checkpoints

test('a complete and approved feature passes every checkpoint and every gate', (t) => {
  const status = approved(t).derive();
  assert.deepEqual(statuses(status), { structure: 'passed', design: 'passed', handoff: 'passed', verified: 'passed' });
  assert.deepEqual([status.feature, status.changeType], ['checkout', 'feature']);
  assert.deepEqual([status.owed, status.invalid, status.problems], [[], [], []]);
  const gates = Object.assign({}, ...Object.values(status.checkpoints).map((c) => c.gates));
  assert.deepEqual(Object.keys(gates).sort(),
    ['F0', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6']);
  assert.ok(Object.values(gates).every((open) => open === true));
  assert.ok(Object.values(status.checkpoints).every((c) => c.missing.length === 0));
});

test('an artifact without a decision leaves structure awaiting approval, not passed', (t) => {
  const { checkpoint } = setup(t);
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
  assert.deepEqual(checkpoint('structure').gates, { G0: false, G1: false, G2: false });
});

test('structure needs a requirement, a brief and a blueprint', (t) => {
  const { checkpoint, edit } = setup(t);
  edit('requirements.json', (data) => { data.nodes = []; });
  edit('feature.json', (data) => { data.documents = []; });
  assert.equal(checkpoint('structure').status, 'open');
  has(checkpoint('structure').missing, /REQ/);
  has(checkpoint('structure').missing, /brief/);
  has(checkpoint('structure').missing, /blueprint/);
});

test('a requirement with no screen is named in missing', (t) => {
  const { checkpoint, addNodes, editNode } = setup(t);
  addNodes('requirements.json', [makeNode('REQ-lost-aaaa')]);
  assert.equal(checkpoint('structure').status, 'open');
  has(checkpoint('structure').missing, /REQ-lost-aaaa/, /SCR/);
  editNode('requirements.json', 'REQ-lost-aaaa', { outOfScope: true });
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
});

test('design stays blocked until structure passes', (t) => {
  const { derive, passUpTo, decide } = setup(t);
  assert.deepEqual(statuses(derive()),
    { structure: 'awaiting-approval', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
  has(derive().checkpoints.design.missing, /structure/);
  passUpTo('foundation');
  decide('checkout', 'structure');
  assert.equal(derive().checkpoints.design.status, 'open');
  assert.equal(derive().checkpoints.handoff.status, 'blocked');
});

test('design needs a prototype with files', (t) => {
  const { checkpoint, editNode, removeNode, passUpTo } = setup(t);
  editNode('design.json', 'PROTO-pay-aaaa', { files: [] });
  passUpTo('design');
  assert.equal(checkpoint('design').status, 'open');
  has(checkpoint('design').missing, /PROTO/, /files/);
  removeNode('design.json', 'PROTO-pay-aaaa');
  has(checkpoint('design').missing, /PROTO/);
});

test('a prototype document counts as the prototype and must be covered by the reviews', (t) => {
  const { checkpoint, removeNode, edit, write, dir, passUpTo } = setup(t);
  removeNode('design.json', 'PROTO-pay-aaaa');
  write(`${dir}/prototype.md`, 'A sketch\n');
  edit('feature.json', (data) =>
    data.documents.push({ id: 'DOC-proto-aaaa', kind: 'prototype', path: `${dir}/prototype.md`, deps: [] }));
  passUpTo('design');
  assert.equal(checkpoint('design').status, 'passed');
  write(`${dir}/prototype.md`, 'Another sketch\n');
  assert.equal(checkpoint('design').status, 'stale');
  has(checkpoint('design').missing, /ux-critique/, /DOC-proto-aaaa/);
});

test('an open critical finding keeps design from passing even with an approval', (t) => {
  const { derive, find } = approved(t);
  find({ severity: 'major', id: 'FND-minor-aaaa' });
  assert.equal(derive().checkpoints.design.status, 'passed');
  find();
  assert.equal(derive().checkpoints.design.status, 'open');
  has(derive().checkpoints.design.missing, /FND-focus-aaaa/, /Put the amount field first/);
  assert.equal(derive().checkpoints.structure.status, 'passed');
  find({ status: 'fixed' });
  assert.equal(derive().checkpoints.design.status, 'passed');
});

test('a finding that is reopened, or fixed at the same moment, or not to be fixed, is open', (t) => {
  const { checkpoint, find } = approved(t);
  const at = '2026-12-20T10:00:00Z';
  find({ at });
  find({ at, status: 'fixed' });
  assert.equal(checkpoint('design').status, 'open');
  // 11:59Z: later, although it sorts before the others as text.
  find({ at: '2026-12-20T09:59:00-02:00', status: 'fixed' });
  assert.equal(checkpoint('design').status, 'passed');
  find({ at: '2026-12-21T00:00:00Z', status: 'wont-fix' });
  assert.equal(checkpoint('design').status, 'open');
});

test('handoff names the requirement without a criterion and the screen without a component', (t) => {
  const { checkpoint, editNode, addNodes, passUpTo } = setup(t);
  editNode('handoff.json', 'AC-pay-aaaa', { deps: [] });
  addNodes('screens.json', [makeNode('SCR-bare-aaaa', ['FLOW-pay-aaaa'])]);
  passUpTo('handoff');
  assert.equal(checkpoint('handoff').status, 'open');
  has(checkpoint('handoff').missing, /REQ-pay-aaaa/, /AC/);
  has(checkpoint('handoff').missing, /SCR-bare-aaaa/, /CMP/);
});

test('a screen and its component may be connected in either direction', (t) => {
  const { checkpoint, editNode, passUpTo } = setup(t);
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa'] });
  editNode('design.json', 'CMP-payform-aaaa', { deps: ['SCR-pay-aaaa'] });
  passUpTo('handoff');
  assert.equal(checkpoint('handoff').status, 'passed');
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'CMP-button-aaaa'] });
  editNode('design.json', 'CMP-payform-aaaa', { deps: [] });
  passUpTo('handoff');
  assert.equal(checkpoint('handoff').status, 'passed');
});

test('handoff needs an approved frontend architecture only with the frontend module', (t) => {
  const { root, checkpoint, write } = approved(t);
  fs.rmSync(path.join(root, 'docs/ux-superpowers/project/frontend-architecture.md'));
  assert.equal(checkpoint('handoff').status, 'open');
  has(checkpoint('handoff').missing, /frontend-architecture\.md/);
  assert.equal(checkpoint('handoff').gates.F0, false);
  write(CONFIG, { modules: ['ux'] });
  assert.equal(checkpoint('handoff').status, 'passed');
  assert.equal('F0' in checkpoint('handoff').gates, false);
});

test('an architecture document in a feature is reported and approves nothing', (t) => {
  const { derive, edit, write } = approved(t);
  write('docs/arch.md', 'x');
  edit('feature.json', (data) =>
    data.documents.push({ id: 'DOC-arch-aaaa', kind: 'architecture', path: 'docs/arch.md', deps: [] }));
  has(derive().problems, /DOC-arch-aaaa/, /project\/frontend-architecture\.md/);
  assert.equal(derive().nodes['DOC-arch-aaaa'], 'draft');
});

test('a gate with nothing to judge follows its checkpoint', (t) => {
  const { checkpoint, removeNode, passUpTo } = setup(t);
  removeNode('handoff.json', 'PCMP-payform-aaaa');
  assert.equal(checkpoint('handoff').gates.F1, false);
  passUpTo('handoff');
  assert.equal(checkpoint('handoff').status, 'passed');
  assert.equal(checkpoint('handoff').gates.F1, true);
});

test('handoff with nothing to approve does not pass', (t) => {
  const { checkpoint, editNode, edit, passUpTo } = setup(t);
  editNode('requirements.json', 'REQ-pay-aaaa', { outOfScope: true });
  edit('handoff.json', (data) => { data.nodes = []; });
  passUpTo('handoff');
  assert.equal(checkpoint('handoff').status, 'open');
  has(checkpoint('handoff').missing, /nothing to approve/);
});

test('editing a covered source file makes verified stale and leaves design passed', (t) => {
  const { derive, write } = approved(t);
  write('src/PayForm.tsx', 'export const PayForm = () => 1;\n');
  assert.deepEqual(statuses(derive()), { structure: 'passed', design: 'passed', handoff: 'passed', verified: 'stale' });
  has(derive().checkpoints.verified.missing, /engineering-tests/, /src\/PayForm\.tsx/);
  assert.equal(derive().checkpoints.verified.gates.F3, false);
});

test('editing a file listed by a PCMP node leaves handoff passed', (t) => {
  const { checkpoint, write } = approved(t);
  write('src/PayForm.tsx', 'changed');
  assert.equal(checkpoint('handoff').status, 'passed');
});

test('evidence with verdict not-verified does not pass', (t) => {
  for (const verdict of ['not-verified', 'blocked', 'fail']) {
    const { checkpoint, prove, passUpTo } = setup(t);
    passUpTo('handoff');
    prove('engineering-tests');
    prove('frontend-review');
    prove('ux-verification', { verdict });
    assert.equal(checkpoint('verified').status, 'open');
    has(checkpoint('verified').missing, /ux-verification/, new RegExp(verdict));
    assert.deepEqual(checkpoint('verified').gates, { F2: true, F3: true, F4: true, F5: false, G6: false, F6: false });
  }
});

test('the latest result for the current content decides, and a tie does not pass', (t) => {
  const { checkpoint, prove } = approved(t);
  prove('engineering-tests', { verdict: 'fail' });
  assert.equal(checkpoint('verified').status, 'open');
  prove('engineering-tests');
  assert.equal(checkpoint('verified').status, 'passed');
  const at = '2026-12-20T00:00:00Z';
  prove('engineering-tests', { at });
  prove('engineering-tests', { at, verdict: 'fail' });
  assert.equal(checkpoint('verified').status, 'open');
});

test('evidence must cover every node its check is about', (t) => {
  const { checkpoint, prove, passUpTo, decide, root } = setup(t);
  passUpTo('structure');
  const covers = { 'SCR-pay-aaaa': coversFor(root, 'checkout', 'structure')['SCR-pay-aaaa'].own };
  prove('ux-critique', { covers });
  prove('accessibility-design');
  decide('checkout', 'design');
  assert.equal(checkpoint('design').status, 'open');
  has(checkpoint('design').missing, /ux-critique/, /PROTO-pay-aaaa/);
  assert.equal(checkpoint('design').missing.some((entry) => /CMP-button-aaaa/.test(entry)), false);
});

test('evidence that names nothing never counts', (t) => {
  const { checkpoint, prove } = setup(t, { changeType: 'bugfix' });
  prove('engineering-tests', { covers: {}, sources: {} });
  assert.equal(checkpoint('verified').status, 'open');
});

test('evidence about a file outside the project never counts', (t) => {
  const { checkpoint, prove, root } = setup(t, { changeType: 'bugfix' });
  const outside = `${root}.txt`;
  fs.writeFileSync(outside, 'x');
  t.after(() => fs.rmSync(outside));
  prove('engineering-tests', { covers: {}, sources: { [`../${path.basename(outside)}`]: hashFile(outside) } });
  assert.notEqual(checkpoint('verified').status, 'passed');
});

test('an unapproved node covered by a checkpoint is named in missing', (t) => {
  const { checkpoint, addNodes } = approved(t);
  addNodes('screens.json', [makeNode('SCR-new-aaaa', ['FLOW-pay-aaaa'])]);
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
  assert.equal(checkpoint('structure').missing.length, 1);
  has(checkpoint('structure').missing, /SCR-new-aaaa/, /screens\.json/, /approval/);
});

test('a changed node makes its checkpoint stale and blocks the later ones', (t) => {
  const { derive, editNode } = approved(t);
  editNode('requirements.json', 'REQ-pay-aaaa', { title: 'Changed' });
  assert.deepEqual(statuses(derive()), { structure: 'stale', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
  has(derive().checkpoints.structure.missing, /REQ-pay-aaaa/, /changed/);
  has(derive().checkpoints.structure.missing, /US-pay-aaaa/, /REQ-pay-aaaa/);
  has(derive().checkpoints.structure.missing, /FLOW-pay-aaaa/, /US-pay-aaaa/);
});

test('an approved project component stays approved in a second feature', (t) => {
  const { derive, addFeature } = approved(t);
  addFeature('refund');
  const second = derive(NOW, 'refund');
  assert.equal(second.nodes['CMP-button-aaaa'], 'approved');
  assert.equal(second.nodes['SCR-pay-aaaa'], 'draft');
  assert.equal(second.checkpoints.structure.status, 'awaiting-approval');
});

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

const exception = { decision: 'exception', reason: 'Payments are down', expires: '2026-12-29T00:00:00Z', covers: {} };

test('an expired emergency exception reopens verified', (t) => {
  const { derive, decide } = setup(t, { changeType: 'emergency' });
  assert.equal(derive().checkpoints.verified.status, 'open');
  assert.deepEqual(derive().owed, []);
  decide('checkout', 'verified', exception);
  assert.deepEqual(statuses(derive()),
    { structure: 'not-applicable', design: 'not-applicable', handoff: 'not-applicable', verified: 'waived' });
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
      { structure: 'not-applicable', design: 'not-applicable', handoff: 'not-applicable', verified: 'passed' });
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
  prove('engineering-tests', { covers: {}, sources: { 'src/PayForm.tsx': hashFile(path.join(root, 'src/PayForm.tsx')) } });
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
    assert.deepEqual(checkpoint, { status: 'not-applicable', gates: {}, missing: [] });
  }
});

// ---- Robustness

test('while a file is invalid nothing is passed and missing names the file', (t) => {
  const { derive, write, dir } = approved(t);
  write(`${dir}/extra.json`, '{');
  assert.deepEqual(statuses(derive()), { structure: 'open', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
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
    assert.deepEqual(Object.keys(status.checkpoints), ['structure', 'design', 'handoff', 'verified']);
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
  assert.deepEqual(project().checkpoints.foundation, { status: 'passed', gates: { F0: true }, missing: [] });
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
  for (const [owner, checkpoint] of [['checkout', 'verified'], ['checkout', 'foundation'], ['project', 'design'],
    ['checkout', 'typo'], ['nope', 'structure']]) {
    assert.deepEqual(ids(owner, checkpoint), []);
  }
  const { own, deps } = coversFor(root, 'project', 'foundation')['CMP-button-aaaa'];
  assert.match(own, /^[0-9a-f]{64}$/);
  assert.deepEqual(deps, { 'TOK-color-aaaa': coversFor(root, 'project', 'foundation')['TOK-color-aaaa'].own });
});
