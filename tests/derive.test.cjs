'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { coversFor, deriveFeature, deriveProject } = require('../scripts/lib/derive.cjs');
const { canonicalJson, hashFile, sha256 } = require('../scripts/lib/hash.cjs');
const { NEED_KINDS, checkRule } = require('../scripts/lib/gates.cjs');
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
  // The design signs the component, so an edit of it asks for no new signature on the screen.
  editNode('design.json', 'CMP-payform-aaaa', { title: 'Changed' });
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'approved');
  assert.equal(derive().checkpoints.structure.status, 'passed');
});

test('a waiver of the structure survives an edit of a component that the design signs', (t) => {
  const { checkpoint, editNode, decide } = setup(t);
  editNode('design.json', 'CMP-payform-aaaa', { deps: [] });
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'CMP-payform-aaaa'] });
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  editNode('design.json', 'CMP-payform-aaaa', { title: 'Changed' });
  assert.equal(checkpoint('structure').status, 'waived');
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
  const { checkpoint, removeNode, passUpTo, write } = setup(t);
  write(CONFIG, { modules: ['ux'] });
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

// ---- Cases from the review: each of them once passed

test('a failed check is not forgotten when an unrelated file changes', (t) => {
  const { root, checkpoint, write, prove, passUpTo } = setup(t);
  write('src/Other.tsx', 'a');
  passUpTo('handoff');
  prove('frontend-review');
  prove('ux-verification');
  const sources = (...files) => Object.fromEntries(files.map((file) => [file, hashFile(path.join(root, file))]));
  prove('engineering-tests');
  prove('engineering-tests', { verdict: 'fail', sources: sources('src/PayForm.tsx', 'src/Other.tsx') });
  write('src/Other.tsx', 'b');
  assert.equal(checkpoint('verified').status, 'open');
  has(checkpoint('verified').missing, /engineering-tests/, /fail/);
  prove('engineering-tests');
  assert.equal(checkpoint('verified').status, 'passed');
});

test('a failed check that names nothing still counts', (t) => {
  const { checkpoint, prove } = approved(t);
  prove('engineering-tests', { verdict: 'fail', covers: {}, sources: {} });
  assert.equal(checkpoint('verified').status, 'open');
  has(checkpoint('verified').missing, /engineering-tests/, /fail/);
});

test('a project node with the ID of a feature node does not hide it', (t) => {
  const { derive, addNodes, editNode, decide, dir } = approved(t);
  const copy = makeNode('PCMP-payform-aaaa', ['CMP-button-aaaa'], { files: ['src/PayForm.tsx'] });
  addNodes('components.json', [copy], 'project');
  decide('project', 'foundation');
  editNode('handoff.json', 'PCMP-payform-aaaa', { title: 'Changed' });
  assert.notEqual(derive().checkpoints.handoff.status, 'passed');
  has(derive().checkpoints.handoff.missing, /PCMP-payform-aaaa/, new RegExp(`${dir}/handoff\\.json`), /components\.json/);
  assert.equal(derive().problems.some((entry) => /no longer exists/.test(entry)), false);
  decide('checkout', 'handoff');
  assert.notEqual(derive().checkpoints.handoff.status, 'passed');
});

test('a bug fix in a component approved by another feature needs ux-verification', (t) => {
  const { root, dir, derive, addFeature, prove, write, passUpTo } = setup(t);
  addFeature('fix-pay', 'bugfix');
  for (const name of ['requirements', 'screens', 'design', 'handoff']) {
    fs.rmSync(path.join(root, `docs/ux-superpowers/features/fix-pay/${name}.json`));
  }
  const verified = () => derive(NOW, 'fix-pay').checkpoints.verified;
  const sources = { 'src/PayForm.tsx': hashFile(path.join(root, 'src/PayForm.tsx')) };
  prove('engineering-tests', { sources }, 'fix-pay');
  assert.equal(verified().status, 'passed');

  passUpTo('handoff');
  assert.equal(verified().status, 'open');
  has(verified().missing, /ux-verification/);
  // A half-edited file may hold the approved component.
  write(`${dir}/handoff.json`, '{');
  assert.equal(verified().status, 'open');
  prove('ux-verification', { sources }, 'fix-pay');
  assert.equal(verified().status, 'passed');
});

test('a bug fix elsewhere is not affected by the components and broken files of other features', (t) => {
  const { derive, addFeature, edit, prove, write, root, dir } = approved(t);
  addFeature('fix-pay', 'bugfix');
  fs.rmSync(path.join(root, 'docs/ux-superpowers/features/fix-pay/handoff.json'));
  edit('feature.json', (data) => { data.sources = ['api/**']; }, 'fix-pay');
  write(`${dir}/extra.json`, '{');
  prove('engineering-tests', { sources: { 'prototype/pay.html': hashFile(path.join(root, 'prototype/pay.html')) } }, 'fix-pay');
  assert.equal(derive(NOW, 'fix-pay').checkpoints.verified.status, 'passed');
});

test('an unsigned removal is noticed whatever the clocks of two merged branches say', (t) => {
  const { root, checkpoint, addNodes, removeNode, editNode, decide, passUpTo } = setup(t);
  passUpTo('foundation');
  addNodes('screens.json', [makeNode('SCR-extra-aaaa', ['FLOW-pay-aaaa', 'CMP-button-aaaa'])]);
  decide('checkout', 'structure', { at: '2026-12-01T00:00:00Z' });
  // The other branch signs an edited story and the flow that reads it, with a clock that is ahead.
  editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  const { 'US-pay-aaaa': story, 'FLOW-pay-aaaa': flow } = coversFor(root, 'checkout', 'structure');
  decide('checkout', 'structure', { at: '2026-12-20T00:00:00Z', covers: { 'US-pay-aaaa': story, 'FLOW-pay-aaaa': flow } });
  assert.equal(checkpoint('structure').status, 'passed');
  removeNode('screens.json', 'SCR-extra-aaaa');
  assert.equal(checkpoint('structure').status, 'stale');
  has(checkpoint('structure').missing, /SCR-extra-aaaa/);
  // The approval of what is left settles it, also with a clock that is behind.
  decide('checkout', 'structure', { at: '2026-11-01T00:00:00Z' });
  assert.equal(checkpoint('structure').status, 'passed');
});

test('files with very many errors or very deep values do not make derive throw', (t) => {
  const { derive, write, dir } = approved(t);
  const deep = (n) => `${'['.repeat(n)}${']'.repeat(n)}`;
  const empty = (n) => Array.from({ length: n }, () => ({}));
  const cases = [
    [`${dir}/extra.json`, { schema: 'ux/nodes@1', nodes: empty(40_000) }],
    [`${dir}/feature.json`, { schema: 'ux/feature@1', documents: empty(60_000) }],
    [`${dir}/decisions/m1-000000000000.json`, `{"deep":${deep(20_000)}}`],
    [CONFIG, `{"approvals":{"structure":${deep(20_000)}}}`],
  ];
  const tooMany = { schema: 'ux/finding@1', nodes: Array(200_000).fill(1) };
  const hash = sha256(canonicalJson(tooMany)).slice(0, 12);
  cases.push([`${dir}/findings/m1-${hash}.json`, JSON.stringify(tooMany)]);
  for (const [file, content] of cases) {
    write(file, content);
    const status = derive();
    assert.notEqual(status.checkpoints.structure.status, 'passed', file);
    assert.ok(status.invalid.length + status.problems.length < 200, file);
  }
});

test('a waiver of verified ends when a component file changes, and when a contract changes', (t) => {
  for (const change of [
    ({ write }) => write('src/PayForm.tsx', 'changed'),
    ({ editNode }) => editNode('handoff.json', 'AC-pay-aaaa', { title: 'Changed' }),
  ]) {
    const feature = setup(t);
    feature.passUpTo('handoff');
    feature.decide('checkout', 'verified', { decision: 'waive', reason: 'demo', expires: LATER });
    assert.equal(feature.checkpoint('verified').status, 'waived');
    change(feature);
    feature.decide('checkout', 'handoff');
    assert.equal(feature.checkpoint('handoff').status, 'passed');
    assert.equal(feature.checkpoint('verified').status, 'open');
  }
});

test('a waiver of verified that is bound to nothing does not count, and missing says so', (t) => {
  const { checkpoint, edit, decide } = setup(t, { changeType: 'bugfix' });
  edit('handoff.json', (data) => { data.nodes = []; });
  decide('checkout', 'verified', { decision: 'waive', reason: 'demo', expires: LATER });
  const { status, missing, needs } = checkpoint('verified');
  assert.equal(status, 'open');
  has(missing, /waiver of verified does not count/, /bound to/);
  assert.ok(needs.some(({ kind, id }) => kind === 'requirement' && id === 'verified'));
});

test('a waiver of a checkpoint that covers nothing counts until a node is added', (t) => {
  const { checkpoint, edit, addNodes, decide, passUpTo } = setup(t);
  edit('handoff.json', (data) => { data.nodes = []; });
  passUpTo('design');
  decide('checkout', 'handoff', { decision: 'waive', reason: 'demo', expires: LATER });
  assert.equal(checkpoint('handoff').status, 'waived');
  addNodes('handoff.json', [makeNode('AC-pay-aaaa', ['REQ-pay-aaaa'])]);
  assert.equal(checkpoint('handoff').status, 'open');
});

test('no waiver counts while the feature has a damaged record', (t) => {
  for (const folder of ['decisions', 'evidence', 'findings']) {
    const { dir, checkpoint, decide, write } = setup(t);
    decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
    assert.equal(checkpoint('structure').status, 'waived');
    write(`${dir}/${folder}/m1-000000000000.json`, '{');
    assert.equal(checkpoint('structure').status, 'open', folder);
    has(checkpoint('structure').missing, /waiver of structure does not count/, /m1-000000000000\.json/);
  }
});

test('a finding that ended a waiver still does when its file is damaged', (t) => {
  const { dir, checkpoint, decide, find, write } = setup(t);
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  const file = find();
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
  write(`${dir}/findings/${file}`, '{');
  assert.equal(checkpoint('structure').status, 'open');
});

test('a damaged project record ends a waiver of the foundation, not one of a feature', (t) => {
  const { root, derive, decide, write } = setup(t);
  const waiver = { decision: 'waive', reason: 'demo', expires: LATER };
  decide('project', 'foundation', waiver);
  decide('checkout', 'structure', waiver);
  const holdsUp = () => derive().checkpoints.design.needs.some(({ message }) => /waits for CMP-button-aaaa/.test(message));
  decide('checkout', 'design');
  for (const folder of ['decisions', 'findings']) {
    const damaged = `docs/ux-superpowers/project/${folder}/m1-000000000000.json`;
    assert.equal(holdsUp(), false);
    write(damaged, '{');
    assert.equal(derive().checkpoints.structure.status, 'waived');
    assert.equal(deriveProject(root, { now: NOW }).checkpoints.foundation.status, 'open');
    assert.equal(holdsUp(), true, folder);
    fs.rmSync(path.join(root, damaged));
  }
  write('docs/ux-superpowers/features/checkout/findings/m1-000000000000.json', '{');
  assert.equal(holdsUp(), false);
});

test('a critical finding recorded after a waiver ends it, one that was known does not', (t) => {
  const { checkpoint, decide, find } = setup(t);
  find({ id: 'FND-known-aaaa' });
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  find({ id: 'FND-known-aaaa', status: 'fixed' });
  find({ id: 'FND-small-aaaa', severity: 'minor' });
  assert.equal(checkpoint('structure').status, 'waived');
  find({ id: 'FND-new-aaaa' });
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
  has(checkpoint('structure').missing, /waiver/, /FND-new-aaaa/);
});

test('a waiver does not count where the policy forbids it, and missing says so', (t) => {
  const { checkpoint, write, decide, prove } = setup(t);
  decide('project', 'foundation');
  decide('checkout', 'structure');
  prove('ux-critique');
  decide('checkout', 'design', { decision: 'waive', reason: 'demo', expires: LATER });
  assert.equal(checkpoint('design').status, 'waived');
  for (const name of ['design', 'accessibility-design']) {
    write(CONFIG, { approvals: { neverWaive: [name] } });
    assert.equal(checkpoint('design').status, 'open');
    has(checkpoint('design').missing, /waiver/, /neverWaive/, new RegExp(name));
  }
  write(CONFIG, { approvals: { neverWaive: ['handoff', 'engineering-tests'] } });
  assert.equal(checkpoint('design').status, 'waived');
  write(CONFIG, '{');
  assert.equal(checkpoint('design').status, 'open');
  has(checkpoint('design').missing, /waiver/, /config\.json/);
});

test('a rejected waiver of verified has to be named by a later one', (t) => {
  const { checkpoint, decide, passUpTo } = setup(t);
  passUpTo('handoff');
  const rejection = decide('checkout', 'verified', { decision: 'reject', reason: 'No' });
  assert.equal(checkpoint('verified').status, 'open');
  const waiver = { decision: 'waive', reason: 'demo', expires: LATER };
  decide('checkout', 'verified', waiver);
  assert.equal(checkpoint('verified').status, 'open');
  decide('checkout', 'verified', { ...waiver, supersedes: [rejection] });
  assert.equal(checkpoint('verified').status, 'waived');
});

test('a component without files keeps handoff from passing', (t) => {
  for (const files of [[], undefined]) {
    const { checkpoint, editNode, passUpTo } = setup(t);
    editNode('handoff.json', 'PCMP-payform-aaaa', { files });
    passUpTo('verified');
    assert.equal(checkpoint('handoff').status, 'open');
    has(checkpoint('handoff').missing, /PCMP-payform-aaaa/, /files/);
  }
});

test('evidence for a built interface must name every file of the components it covers', (t) => {
  for (const check of ['engineering-tests', 'frontend-review', 'ux-verification']) {
    const { checkpoint, prove, passUpTo } = setup(t);
    passUpTo('handoff');
    for (const name of ['engineering-tests', 'frontend-review', 'ux-verification']) {
      prove(name, name === check ? { sources: {} } : {});
    }
    assert.equal(checkpoint('verified').status, 'open');
    has(checkpoint('verified').missing, new RegExp(check), /src\/PayForm\.tsx/);
  }
});

test('a component file may be written with a leading ./', (t) => {
  const { root, checkpoint, editNode, passUpTo, prove } = setup(t);
  editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['./src/PayForm.tsx'] });
  passUpTo('handoff');
  const sources = { 'src/PayForm.tsx': hashFile(path.join(root, 'src/PayForm.tsx')) };
  for (const name of ['engineering-tests', 'frontend-review', 'ux-verification']) prove(name, { sources });
  assert.equal(checkpoint('verified').status, 'passed');
});

test('a missing configuration gives the same rules as an unreadable one', (t) => {
  const { root, derive } = approved(t);
  fs.rmSync(path.join(root, CONFIG));
  assert.equal(derive().checkpoints.handoff.status, 'awaiting-approval');
  has(derive().problems, /config\.json/, /does not exist/);
});

test('a future date that keeps a finding or a failed check open is named', (t) => {
  const { checkpoint, find, prove } = approved(t);
  const at = '2030-01-01T00:00:00Z';
  prove('engineering-tests', { at, verdict: 'fail' });
  has(checkpoint('verified').missing, /engineering-tests/, /2030-01-01/, /future/);
  find({ at });
  find({ status: 'fixed' });
  has(checkpoint('design').missing, /FND-focus-aaaa/, /2030-01-01/, /future/);
});

test('missing names both ways out of a rejection', (t) => {
  const { checkpoint, decide } = approved(t);
  decide('checkout', 'structure', { decision: 'reject', reason: 'No' });
  has(checkpoint('structure').missing, /REQ-pay-aaaa/, /change it/, /person.*overrid/);
});

test('missing does not ask to settle a waived node', (t) => {
  const { root, checkpoint, decide, addNodes, editNode } = setup(t);
  decide('project', 'foundation');
  addNodes('design.json', [makeNode('CMP-open-aaaa')]);
  editNode('design.json', 'PROTO-pay-aaaa', { deps: ['SCR-pay-aaaa', 'CMP-open-aaaa'] });
  const covers = coversFor(root, 'checkout', 'design');
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  delete covers['CMP-open-aaaa'];
  decide('checkout', 'design', { covers });
  const [entry] = checkpoint('design').missing.filter((text) => text.startsWith('PROTO-pay-aaaa'));
  assert.match(entry, /waits for CMP-open-aaaa:/);
});

test('missing names what changed since the latest matching decision', (t) => {
  const { root, checkpoint, editNode, edit, decide } = setup(t);
  edit('feature.json', (data) => { data.documents[1].deps = ['REQ-pay-aaaa', 'US-pay-aaaa']; });
  // Written first, so its file name comes first, but decided last.
  decide('checkout', 'structure', { at: '2026-12-20T00:00:00Z' });
  const older = coversFor(root, 'checkout', 'structure');
  older['DOC-blueprint-aaaa'].deps['REQ-pay-aaaa'] = 'older';
  decide('checkout', 'structure', { at: '2026-12-01T00:00:00Z', covers: older });
  editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  const [entry] = checkpoint('structure').missing.filter((text) => text.startsWith('DOC-blueprint-aaaa'));
  assert.match(entry, /US-pay-aaaa/);
  assert.doesNotMatch(entry, /REQ-pay-aaaa/);
});

test('the foundation is not-applicable after all project files are deleted, with a line in problems', (t) => {
  const { root } = approved(t);
  for (const name of ['tokens.json', 'components.json', 'frontend-architecture.md']) {
    fs.rmSync(path.join(root, 'docs/ux-superpowers/project', name));
  }
  const status = deriveProject(root, { now: NOW });
  assert.deepEqual(statuses(status), { foundation: 'not-applicable' });
  has(status.problems, /CMP-button-aaaa/, /foundation/);
});

test('a waiver of verified ends when a missing component file appears', (t) => {
  const { root, checkpoint, write, decide, passUpTo } = setup(t);
  fs.rmSync(path.join(root, 'src/PayForm.tsx'));
  passUpTo('handoff');
  assert.equal(coversFor(root, 'checkout', 'verified')['file:src/PayForm.tsx'].own, 'missing');
  decide('checkout', 'verified', { decision: 'waive', reason: 'demo', expires: LATER });
  assert.equal(checkpoint('verified').status, 'waived');
  write('src/PayForm.tsx', 'new');
  assert.equal(checkpoint('verified').status, 'open');
});

test('a waiver does not count while one of its nodes has a second definition', (t) => {
  const { derive, checkpoint, write, dir, decide } = setup(t);
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  write(`${dir}/zz.json`, nodesFile(makeNode('SCR-pay-aaaa', [], { title: 'Copy' })));
  assert.equal(checkpoint('structure').status, 'open');
  has(checkpoint('structure').missing, /waiver/, /SCR-pay-aaaa/);
  assert.equal(derive().problems.some((entry) => /no longer exists/.test(entry)), false);
});

test('a refused waiver does not keep a checkpoint from passing by itself', (t) => {
  const { checkpoint, write, decide } = setup(t);
  write(CONFIG, { approvals: { neverWaive: ['structure'] } });
  decide('project', 'foundation');
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  decide('checkout', 'structure');
  assert.deepEqual([checkpoint('structure').status, checkpoint('structure').missing], ['passed', []]);
});

test('a finding in one feature does not end a waiver of the project foundation', (t) => {
  const { derive, decide, find } = setup(t);
  decide('project', 'foundation', { decision: 'waive', reason: 'demo', expires: LATER });
  decide('checkout', 'structure');
  find();
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'approved');
  find({}, 'project');
  assert.equal(derive().nodes['SCR-pay-aaaa'], 'held');
});

test('missing looks through a waived node for what really holds an item', (t) => {
  const { checkpoint, decide, prove } = setup(t);
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  prove('ux-critique');
  decide('checkout', 'design');
  const [entry] = checkpoint('design').missing.filter((text) => text.startsWith('PROTO-pay-aaaa'));
  assert.match(entry, /waits for CMP-button-aaaa:/);
});

test('a rejection of older content does not concern a waiver of verified', (t) => {
  const { checkpoint, write, editNode, decide, passUpTo } = setup(t);
  passUpTo('design');
  decide('checkout', 'verified', { decision: 'reject', reason: 'No' });
  editNode('handoff.json', 'AC-pay-aaaa', { title: 'New' });
  editNode('handoff.json', 'PCMP-payform-aaaa', { title: 'New' });
  write('src/PayForm.tsx', 'new');
  decide('checkout', 'handoff');
  decide('checkout', 'verified', { decision: 'waive', reason: 'demo', expires: LATER });
  assert.equal(checkpoint('verified').status, 'waived');
});

test('deleting everything a checkpoint covered is not settled by separate approvals', (t) => {
  const { root, checkpoint, edit, decide } = setup(t);
  const covers = coversFor(root, 'checkout', 'handoff');
  for (const id of Object.keys(covers)) decide('checkout', 'handoff', { covers: { [id]: covers[id] } });
  edit('handoff.json', (data) => { data.nodes = []; });
  for (const id of Object.keys(covers)) has(checkpoint('handoff').missing, new RegExp(id), /removed/);
});

/** An approved checkout and a bug fix over src/, with only engineering-tests of the given file. */
function withBugFix(t, file = 'src/PayForm.tsx') {
  const feature = approved(t);
  feature.addFeature('fix-pay', 'bugfix');
  for (const name of ['requirements', 'screens', 'design', 'handoff']) {
    fs.rmSync(path.join(feature.root, `docs/ux-superpowers/features/fix-pay/${name}.json`));
  }
  feature.prove('engineering-tests', { sources: { [file]: hashFile(path.join(feature.root, file)) } }, 'fix-pay');
  return { ...feature, verified: () => feature.derive(NOW, 'fix-pay').checkpoints.verified.status };
}

test('a bug fix sees a component whose path starts with ./, or whose decision cannot be read', (t) => {
  const { root, dir, write, editNode, verified } = withBugFix(t);
  editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['./src/PayForm.tsx'] });
  assert.equal(verified(), 'open');
  fs.rmSync(path.join(root, dir, 'decisions'), { recursive: true });
  assert.equal(verified(), 'passed');
  write(`${dir}/decisions/m1-000000000000.json`, '{');
  assert.equal(verified(), 'open');
});

test('a bug fix ignores a deleted screen in another feature that has a broken file', (t) => {
  const { dir, write, edit, removeNode, verified } = withBugFix(t, 'prototype/pay.html');
  edit('feature.json', (data) => { data.sources = ['api/**']; }, 'fix-pay');
  removeNode('screens.json', 'SCR-pay-aaaa');
  write(`${dir}/extra.json`, '{');
  assert.equal(verified(), 'passed');
});

test('with the frontend module, handoff needs a component contract in the feature', (t) => {
  const { root, checkpoint, addNodes, removeNode, passUpTo, prove, write } = setup(t);
  removeNode('handoff.json', 'PCMP-payform-aaaa');
  addNodes('components.json', [makeNode('PCMP-shared-aaaa', [], { files: ['src/PayForm.tsx'] })], 'project');
  write('README.md', 'x');
  passUpTo('handoff');
  const sources = { 'README.md': hashFile(path.join(root, 'README.md')) };
  for (const name of ['engineering-tests', 'frontend-review', 'ux-verification']) prove(name, { sources });
  assert.equal(checkpoint('handoff').status, 'open');
  has(checkpoint('handoff').missing, /PCMP/);
  assert.notEqual(checkpoint('verified').status, 'passed');
  write(CONFIG, { modules: ['ux'] });
  assert.equal(checkpoint('handoff').status, 'passed');
});

test('without component contracts, evidence for the built interface must name a file', (t) => {
  const { root, checkpoint, removeNode, passUpTo, prove, write } = setup(t);
  write(CONFIG, { modules: ['ux'] });
  removeNode('handoff.json', 'PCMP-payform-aaaa');
  passUpTo('handoff');
  const checks = ['engineering-tests', 'frontend-review', 'ux-verification'];
  const screen = { covers: { 'SCR-pay-aaaa': coversFor(root, 'checkout', 'structure')['SCR-pay-aaaa'].own } };
  prove('engineering-tests');
  prove('frontend-review', screen);
  prove('ux-verification');
  assert.equal(checkpoint('verified').status, 'open');
  for (const name of checks) has(checkpoint('verified').missing, new RegExp(name), /source file/);
  const sources = { 'src/PayForm.tsx': hashFile(path.join(root, 'src/PayForm.tsx')) };
  for (const name of checks) prove(name, { sources });
  assert.equal(checkpoint('verified').status, 'passed');
});

test('a bug fix without source globs touches the components that its evidence names', (t) => {
  for (const [file, expected] of [['./src/PayForm.tsx', 'open'], ['README.md', 'passed']]) {
    const { root, derive, addFeature, edit, prove, write } = approved(t);
    write('README.md', 'x');
    addFeature('fix-pay', 'bugfix');
    fs.rmSync(path.join(root, 'docs/ux-superpowers/features/fix-pay/handoff.json'));
    edit('feature.json', (data) => { data.sources = []; }, 'fix-pay');
    prove('engineering-tests', { covers: {}, sources: { [file]: hashFile(path.join(root, file)) } }, 'fix-pay');
    assert.equal(derive(NOW, 'fix-pay').checkpoints.verified.status, expected, file);
  }
});

test('evidence with thousands of sources is compared quickly', () => {
  const files = Array.from({ length: 3000 }, (_, i) => `src/components/part-${i}/Component.tsx`);
  const nodes = files.slice(-200).map((file, i) => ({
    id: `PCMP-n${i}-aaaa`, kind: 'PCMP', scope: 'feature', own: 'a', deps: [], data: { files: [`./${file}`] },
  }));
  const record = {
    check: 'frontend-review', verdict: 'pass', at: '2026-12-01T00:00:00Z',
    covers: Object.fromEntries(nodes.map((node) => [node.id, 'a'])),
    sources: Object.fromEntries(files.map((file) => [file, 'h'])),
  };
  const state = {
    changeType: 'feature', now: NOW.getTime(), evidence: [record], fileHash: () => 'h',
    nodes: new Map(nodes.map((node) => [node.id, node])),
  };
  const start = performance.now();
  assert.deepEqual(checkRule({ check: 'evidence', name: 'frontend-review' }, state).needs, []);
  assert.ok(performance.now() - start < 500, `took ${performance.now() - start} ms`);
});

// ---- Needs as data

/** Each case leads to one need of the kind it is named after. */
const NEEDS = {
  signature: { id: 'SCR-pay-aaaa', at: 'structure', make: (f) => f.decide('project', 'foundation') },
  // Its own approval would not be enough: the shared button is not approved either.
  draft: { id: 'SCR-pay-aaaa', at: 'structure', make: () => {} },
  changed: {
    id: 'REQ-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'New' }),
  },
  suspect: {
    id: 'US-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'New' }),
  },
  held: {
    id: 'FLOW-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'New' }),
  },
  rejected: {
    id: 'SCR-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.decide(f.slug, 'structure', { decision: 'reject', reason: 'No' }),
  },
  removed: {
    id: 'PROTO-pay-aaaa', at: 'design', passed: true,
    make: (f) => f.removeNode('design.json', 'PROTO-pay-aaaa'),
  },
  invalid: {
    id: 'docs/ux-superpowers/features/checkout/extra.json', at: 'structure', passed: true,
    make: (f) => f.write(`${f.dir}/extra.json`, '{'),
  },
  duplicate: {
    id: 'SCR-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.write(`${f.dir}/zz.json`, nodesFile(makeNode('SCR-pay-aaaa'))),
  },
  finding: { id: 'FND-focus-aaaa', at: 'design', passed: true, make: (f) => f.find() },
  check: {
    id: 'engineering-tests', at: 'verified', passed: true,
    make: (f) => f.prove('engineering-tests', { verdict: 'fail' }),
  },
  requirement: {
    id: 'REQ-lost-aaaa', at: 'structure', passed: true,
    make: (f) => f.addNodes('requirements.json', [makeNode('REQ-lost-aaaa')]),
  },
  blocked: { id: 'structure', at: 'design', make: () => {} },
};

test('the exported kinds are exactly the ones tested here', () => {
  assert.deepEqual([...NEED_KINDS].sort(), Object.keys(NEEDS).sort());
});

for (const [kind, { id, at, passed, make }] of Object.entries(NEEDS)) {
  test(`needs has the kind ${kind} with what it is about`, (t) => {
    const feature = passed ? approved(t) : setup(t);
    make(feature);
    const { needs, missing } = feature.checkpoint(at);
    const found = needs.filter((need) => need.kind === kind && need.id === id);
    assert.equal(found.length, 1, JSON.stringify(needs, null, 1));
    assert.match(found[0].message, /\w/);
    assert.deepEqual(needs.map((need) => need.message), missing);
    assert.ok(needs.every((need) => NEED_KINDS.includes(need.kind)));
  });
}

test('a need that is about nothing in particular has no id', (t) => {
  const { checkpoint, edit } = setup(t);
  edit('requirements.json', (data) => { data.nodes = []; });
  const need = checkpoint('structure').needs.find(({ message }) => /no requirement/.test(message));
  assert.deepEqual(Object.keys(need), ['kind', 'message']);
});

test('a node with a missing dependency needs more than a signature', (t) => {
  const { checkpoint, decide, addNodes } = setup(t);
  decide('project', 'foundation');
  addNodes('screens.json', [makeNode('SCR-new-aaaa', ['FLOW-none-aaaa'])]);
  const kindOf = (id) => checkpoint('structure').needs.find((need) => need.id === id && need.kind !== 'requirement').kind;
  assert.equal(kindOf('SCR-new-aaaa'), 'draft');
  assert.equal(kindOf('SCR-pay-aaaa'), 'signature');
});

test('needs stays complete under a waiver, while missing is empty', (t) => {
  const { checkpoint, addNodes, find, passUpTo, decide } = setup(t);
  passUpTo('structure');
  addNodes('design.json', [makeNode('CMP-new-aaaa')]);
  find();
  const before = checkpoint('design').needs;
  decide('checkout', 'design', { decision: 'waive', reason: 'demo', expires: LATER });
  const { status, missing, needs } = checkpoint('design');
  assert.deepEqual([status, missing], ['waived', []]);
  assert.deepEqual(needs, before);
  assert.deepEqual(new Set(needs.map((need) => need.kind)), new Set(['check', 'finding', 'signature']));
});

test('needs under a waiver names a node that is held within its own checkpoint', (t) => {
  const { derive, checkpoint, editNode, decide } = approved(t);
  editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  const before = checkpoint('structure').needs;
  assert.deepEqual(before.map(({ kind, id }) => [kind, id]),
    [['changed', 'US-pay-aaaa'], ['suspect', 'FLOW-pay-aaaa'], ['held', 'SCR-pay-aaaa']]);

  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  const { nodes, checkpoints } = derive();
  assert.deepEqual(checkpoints.structure.needs, before);
  // The waiver still lets everything through that it let through before.
  assert.deepEqual([checkpoints.structure.status, checkpoints.structure.missing], ['waived', []]);
  assert.equal(nodes['SCR-pay-aaaa'], 'approved');
  assert.deepEqual([checkpoints.design.status, checkpoints.design.needs], ['passed', []]);
});

test('a waived checkpoint that is still blocked keeps its short list of missing work', (t) => {
  const { checkpoint, addNodes, editNode, decide, passUpTo } = setup(t);
  addNodes('handoff.json', [makeNode('API-pay-aaaa'), makeNode('AC-api-aaaa', ['API-pay-aaaa']), makeNode('AC-all-aaaa', ['AC-api-aaaa'])]);
  passUpTo('verified');
  addNodes('design.json', [makeNode('CMP-new-aaaa')]);
  editNode('handoff.json', 'API-pay-aaaa', { title: 'Changed' });
  decide('checkout', 'handoff', { decision: 'waive', reason: 'demo', expires: LATER });
  const { status, missing, needs } = checkpoint('handoff');
  assert.equal(status, 'blocked');
  assert.deepEqual(needs.map(({ kind, id }) => [kind, id]),
    [['blocked', 'design'], ['changed', 'API-pay-aaaa'], ['suspect', 'AC-api-aaaa'], ['held', 'AC-all-aaaa']]);
  assert.deepEqual(missing, needs.slice(0, 3).map((need) => need.message));
});

/** Ways to leave work open, as {name: change}. A change may return the rejections that a waiver must name. */
const OPEN_WORK = {
  'nothing approved': () => {},
  'a changed story': ({ passUpTo, editNode }) => {
    passUpTo('verified');
    editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  },
  'a changed token': ({ passUpTo, editNode }) => {
    passUpTo('verified');
    editNode('tokens.json', 'TOK-color-aaaa', { title: 'Changed' }, 'project');
  },
  'a story of its own checkpoint behind a later one': ({ passUpTo, addNodes, editNode }) => {
    addNodes('design.json', [makeNode('CMP-between-aaaa', ['US-pay-aaaa'])]);
    editNode('screens.json', 'SCR-pay-aaaa', { deps: ['CMP-between-aaaa'] });
    passUpTo('verified');
    editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  },
  'a rejected flow': ({ passUpTo, editNode, root, decide }) => {
    passUpTo('verified');
    editNode('screens.json', 'FLOW-pay-aaaa', { title: 'Changed' });
    const { 'FLOW-pay-aaaa': flow } = coversFor(root, 'checkout', 'structure');
    return { structure: [decide('checkout', 'structure', { decision: 'reject', reason: 'No', covers: { 'FLOW-pay-aaaa': flow } })] };
  },
  'a removed story': ({ passUpTo, removeNode }) => {
    passUpTo('verified');
    removeNode('requirements.json', 'US-pay-aaaa');
  },
  'a cycle': ({ passUpTo, editNode }) => {
    editNode('requirements.json', 'REQ-pay-aaaa', { deps: ['US-pay-aaaa'] });
    passUpTo('verified');
  },
  'a changed component with others behind it': ({ passUpTo, addNodes, editNode }) => {
    addNodes('design.json', [makeNode('CMP-form-aaaa', ['CMP-payform-aaaa']), makeNode('CMP-page-aaaa', ['CMP-form-aaaa'])]);
    addNodes('handoff.json', [makeNode('API-pay-aaaa'), makeNode('AC-api-aaaa', ['API-pay-aaaa']), makeNode('AC-all-aaaa', ['AC-api-aaaa'])]);
    passUpTo('verified');
    editNode('design.json', 'CMP-payform-aaaa', { title: 'Changed' });
    editNode('handoff.json', 'API-pay-aaaa', { title: 'Changed' });
  },
  'a stray node': ({ passUpTo, addNodes, editNode }) => {
    addNodes('components.json', [makeNode('SCR-stray-aaaa')], 'project');
    editNode('requirements.json', 'US-pay-aaaa', { deps: ['REQ-pay-aaaa', 'SCR-stray-aaaa'] });
    passUpTo('verified');
  },
  'a duplicate': ({ passUpTo, write, dir }) => {
    passUpTo('verified');
    write(`${dir}/zz.json`, nodesFile(makeNode('US-pay-aaaa')));
  },
  'a critical finding and a changed file': ({ passUpTo, find, write }) => {
    passUpTo('verified');
    find();
    write('src/PayForm.tsx', 'changed');
  },
};
/** Waivers of these do not count, which `needs` explains in one more entry. */
const REFUSED = { 'a duplicate': ['structure'] };

for (const [name, leaveOpen] of Object.entries(OPEN_WORK)) {
  test(`needs is the same with and without a waiver: ${name}`, (t) => {
    for (const waived of ['foundation', 'structure', 'design', 'handoff', 'verified']) {
      const { root, decide, derive, ...rest } = setup(t);
      const rejections = leaveOpen({ root, decide, ...rest })?.[waived];
      const owner = waived === 'foundation' ? 'project' : 'checkout';
      const look = () => (owner === 'project' ? deriveProject(root, { now: NOW }) : derive()).checkpoints[waived];
      const before = look();
      decide(owner, waived, {
        decision: 'waive', reason: 'demo', expires: LATER, ...(rejections && { supersedes: rejections }),
      });
      const { needs, status, missing } = look();
      const isNote = (need) => /^The waiver of /.test(need.message);
      assert.deepEqual(needs.filter((need) => !isNote(need)), before.needs, waived);

      const isRefused = Boolean(REFUSED[name]?.includes(waived));
      assert.equal(needs.some(isNote), isRefused, waived);
      if (isRefused || ['passed', 'blocked'].includes(before.status)) assert.equal(status, before.status, waived);
      else assert.deepEqual([status, missing], ['waived', []], waived);
    }
  });
}

test('needs is the same with and without an exception', (t) => {
  for (const [name, leaveOpen] of Object.entries(OPEN_WORK)) {
    const { decide, derive, ...rest } = setup(t, { changeType: 'emergency' });
    leaveOpen({ decide, derive, ...rest });
    const before = derive().checkpoints;
    decide('checkout', 'verified', exception);
    const { verified, ...others } = derive().checkpoints;
    assert.deepEqual(verified.needs, before.verified.needs, name);
    assert.equal(verified.status, before.verified.needs.length ? 'waived' : 'passed', name);
    assert.deepEqual({ ...others, verified: before.verified }, before, name);
  }
});

test('needs lists the owed checks under an exception', (t) => {
  const { derive, decide, prove } = setup(t, { changeType: 'emergency' });
  decide('checkout', 'verified', exception);
  prove('engineering-tests');
  const { checkpoints, owed } = derive();
  const { status, missing, needs } = checkpoints.verified;
  assert.deepEqual([status, missing], ['waived', []]);
  assert.deepEqual(needs.map(({ kind, id }) => [kind, id]), [['check', 'frontend-review'], ['check', 'ux-verification']]);
  assert.deepEqual(owed, ['frontend-review', 'ux-verification']);
});

test('the foundation has needs too', (t) => {
  const { root } = setup(t);
  const { needs } = deriveProject(root, { now: NOW }).checkpoints.foundation;
  assert.deepEqual(needs.map(({ kind, id }) => [kind, id]), [
    ['signature', 'TOK-color-aaaa'], ['signature', 'CMP-button-aaaa'], ['signature', 'DOC-frontend-architecture-root'],
  ]);
});

// ---- What an approval would not settle

/** The needs about nodes at a checkpoint, as a map from ID to {kind, waitsFor}. */
const waiting = (checkpoint) => Object.fromEntries(checkpoint.needs
  .filter((need) => need.waitsFor)
  .map(({ id, kind, waitsFor }) => [id, { kind, waitsFor }]));

test('waitsFor names an outside cause, directly and behind an item of the same checkpoint', (t) => {
  const { checkpoint, decide, addNodes, editNode } = setup(t);
  addNodes('screens.json', [makeNode('SCR-next-aaaa', ['SCR-pay-aaaa'])]);
  editNode('screens.json', 'FLOW-pay-aaaa', { deps: ['US-pay-aaaa', 'CMP-button-aaaa', 'TOK-color-aaaa'] });
  let nodes = waiting(checkpoint('structure'));
  assert.deepEqual(nodes['SCR-pay-aaaa'], { kind: 'draft', waitsFor: ['CMP-button-aaaa', 'TOK-color-aaaa'] });
  assert.deepEqual(nodes['SCR-next-aaaa'], { kind: 'draft', waitsFor: ['CMP-button-aaaa', 'TOK-color-aaaa'] });
  assert.deepEqual(nodes['REQ-pay-aaaa'], { kind: 'signature', waitsFor: [] });
  decide('checkout', 'structure');
  nodes = waiting(checkpoint('structure'));
  assert.deepEqual(nodes['SCR-next-aaaa'], { kind: 'held', waitsFor: ['CMP-button-aaaa', 'TOK-color-aaaa'] });
  decide('project', 'foundation');
  assert.equal(checkpoint('structure').status, 'passed');
});

test('waitsFor is empty when only items of the same checkpoint hold a node', (t) => {
  const { checkpoint, editNode } = approved(t);
  editNode('screens.json', 'FLOW-pay-aaaa', { title: 'Changed' });
  assert.deepEqual(waiting(checkpoint('structure')), {
    'FLOW-pay-aaaa': { kind: 'changed', waitsFor: [] },
    'SCR-pay-aaaa': { kind: 'suspect', waitsFor: [] },
  });
  assert.deepEqual(waiting(checkpoint('design'))['PROTO-pay-aaaa'], { kind: 'held', waitsFor: ['SCR-pay-aaaa'] });
  editNode('screens.json', 'FLOW-pay-aaaa', { title: 'FLOW-pay-aaaa' });
  editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'], { kind: 'held', waitsFor: [] });
});

test('waitsFor names a missing dependency, also of an item in between', (t) => {
  const { checkpoint, removeNode } = approved(t);
  removeNode('requirements.json', 'US-pay-aaaa');
  const nodes = waiting(checkpoint('structure'));
  assert.deepEqual(nodes['FLOW-pay-aaaa'], { kind: 'suspect', waitsFor: ['US-pay-aaaa'] });
  assert.deepEqual(nodes['SCR-pay-aaaa'], { kind: 'held', waitsFor: ['US-pay-aaaa'] });
});

test('waitsFor names the members of a cycle, for them and for what depends on them', (t) => {
  const { checkpoint, editNode, decide } = setup(t);
  decide('project', 'foundation');
  editNode('requirements.json', 'REQ-pay-aaaa', { deps: ['US-pay-aaaa'] });
  const cycle = ['REQ-pay-aaaa', 'US-pay-aaaa'];
  for (const kind of ['draft', 'held']) {
    const nodes = waiting(checkpoint('structure'));
    for (const id of [...cycle, 'FLOW-pay-aaaa', 'SCR-pay-aaaa']) assert.deepEqual(nodes[id], { kind, waitsFor: cycle }, id);
    assert.deepEqual(nodes['DOC-brief-aaaa']?.waitsFor ?? [], []);
    decide('checkout', 'structure');
  }
});

test('waitsFor of a rejected item is empty unless something outside is open too', (t) => {
  const { checkpoint, decide, editNode } = approved(t);
  decide('checkout', 'structure', { decision: 'reject', reason: 'No' });
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'], { kind: 'rejected', waitsFor: [] });
  // A token that nothing but the button uses: the content and dependencies of the screen stay the same.
  editNode('tokens.json', 'TOK-color-aaaa', { title: 'Changed' }, 'project');
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'], { kind: 'rejected', waitsFor: ['CMP-button-aaaa'] });
});

test('waitsFor names a node that no checkpoint covers and a duplicate', (t) => {
  const { checkpoint, addNodes, decide, write, dir } = setup(t);
  decide('project', 'foundation');
  addNodes('components.json', [makeNode('SCR-stray-aaaa')], 'project');
  addNodes('screens.json', [makeNode('SCR-a-aaaa', ['SCR-stray-aaaa']), makeNode('SCR-b-aaaa', ['FLOW-pay-aaaa'])]);
  write(`${dir}/zz.json`, nodesFile(makeNode('FLOW-pay-aaaa')));
  const nodes = waiting(checkpoint('structure'));
  assert.deepEqual(nodes['SCR-a-aaaa'].waitsFor, ['SCR-stray-aaaa']);
  assert.deepEqual(nodes['SCR-b-aaaa'].waitsFor, ['FLOW-pay-aaaa']);
});

test('waitsFor leaves out waived nodes and later checkpoints, but looks behind them', (t) => {
  const { checkpoint, decide, editNode } = setup(t);
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  assert.deepEqual(waiting(checkpoint('design'))['PROTO-pay-aaaa'].waitsFor, ['CMP-button-aaaa']);
  editNode('design.json', 'CMP-payform-aaaa', { deps: ['TOK-color-aaaa'] });
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['CMP-payform-aaaa'] });
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'].waitsFor, ['TOK-color-aaaa']);
});

test('needs that are not about a node have no waitsFor', (t) => {
  const { checkpoint, find } = setup(t);
  find();
  const { needs } = checkpoint('design');
  const NODE_KINDS = ['signature', 'draft', 'changed', 'suspect', 'held', 'rejected'];
  for (const need of needs) assert.equal('waitsFor' in need, NODE_KINDS.includes(need.kind), need.kind);
  assert.ok(needs.some((need) => need.waitsFor) && needs.some((need) => !need.waitsFor));
});

test('a very large cycle or fan of open dependencies does not make derive throw or crawl', (t) => {
  const { derive, write, dir } = setup(t);
  const ids = Array.from({ length: 5_000 }, (_, i) => `US-n${i}-aaaa`);
  const cycle = ids.map((id, i) => makeNode(id, [ids.at(i - 1)]));
  const tail = ids.map((id, i) => makeNode(id.replace('US-n', 'US-t'), [i ? ids[i - 1].replace('US-n', 'US-t') : ids[0]]));
  write(`${dir}/loop.json`, nodesFile(...cycle, ...tail));
  const start = performance.now();
  const { needs } = derive().checkpoints.structure;
  assert.ok(needs.filter((need) => /^US-[nt]/.test(need.id)).every((need) => need.waitsFor.length > 0));
  assert.ok(performance.now() - start < 5000, `took ${performance.now() - start} ms`);
});

test('a missing dependency of a later checkpoint does not concern an earlier item', (t) => {
  const { checkpoint, decide, editNode } = setup(t);
  decide('project', 'foundation');
  editNode('design.json', 'CMP-payform-aaaa', { deps: ['TOK-none-aaaa'] });
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'CMP-payform-aaaa'] });
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'], { kind: 'signature', waitsFor: [] });
  assert.deepEqual(waiting(checkpoint('design'))['CMP-payform-aaaa'], { kind: 'draft', waitsFor: ['TOK-none-aaaa'] });
});

test('waitsFor names at most 100 causes', (t) => {
  const { checkpoint, addNodes } = setup(t);
  const ids = Array.from({ length: 150 }, (_, i) => `TOK-n${i}-aaaa`);
  addNodes('tokens.json', ids.map((id) => makeNode(id)), 'project');
  addNodes('screens.json', [makeNode('SCR-fan-aaaa', ids)]);
  assert.equal(waiting(checkpoint('structure'))['SCR-fan-aaaa'].waitsFor.length, 100);
});
