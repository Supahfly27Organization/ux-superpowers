'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { coversFor, deriveProject } = require('../scripts/lib/derive.cjs');
const { checkpointOf } = require('../scripts/lib/gates.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { makeNode, AGENT } = require('./helpers.cjs');
const { NOW, LATER, CONFIG, setup, approved, statuses, has, twoChains } = require('./derive-helpers.cjs');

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
  assert.deepEqual(statuses(status),
    { brief: 'not-applicable', structure: 'passed', design: 'passed', handoff: 'passed', verified: 'passed' });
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
    { brief: 'not-applicable', structure: 'awaiting-approval', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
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
  assert.deepEqual(statuses(derive()),
    { brief: 'not-applicable', structure: 'passed', design: 'passed', handoff: 'passed', verified: 'stale' });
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
  assert.deepEqual(statuses(derive()),
    { brief: 'not-applicable', structure: 'stale', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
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

// ---- The brief of a new product

const BRIEF = 'DOC-brief-aaaa';
const RESEARCH = 'DOC-research-aaaa';
/** Adds a research document to the feature. */
function addResearch({ write, edit, dir }) {
  write(`${dir}/research.md`, '# Research\n');
  edit('feature.json', (data) => {
    data.documents.push({ id: RESEARCH, kind: 'research', path: `${dir}/research.md`, deps: [] });
  });
}
const setBriefDeps = ({ edit }, deps) => edit('feature.json', (data) => { data.documents[0].deps = deps; });

test('a new product has its brief signed before structure', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  addResearch(feature);
  const { derive, checkpoint, decide, root, slug } = feature;
  assert.deepEqual(statuses(derive()),
    { brief: 'awaiting-approval', structure: 'blocked', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
  assert.deepEqual(checkpoint('brief').gates, { G1: false });
  has(checkpoint('structure').missing, /The checkpoint brief must pass first/);

  assert.deepEqual(Object.keys(coversFor(root, slug, 'brief')).sort(), [BRIEF, RESEARCH]);
  assert.ok(![BRIEF, RESEARCH].some((id) => Object.hasOwn(coversFor(root, slug, 'structure'), id)));
  decide('project', 'foundation');
  decide(slug, 'brief');
  assert.deepEqual(statuses(derive()),
    { brief: 'passed', structure: 'awaiting-approval', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
  assert.equal(derive().nodes['REQ-pay-aaaa'], 'draft');
  decide(slug, 'structure');
  assert.equal(checkpoint('structure').status, 'passed');
});

test('a complete new product passes all five checkpoints', (t) => {
  const { derive } = approved(t, { changeType: 'greenfield' });
  assert.deepEqual(statuses(derive()),
    { brief: 'passed', structure: 'passed', design: 'passed', handoff: 'passed', verified: 'passed' });
  assert.deepEqual(derive().problems, []);
});

test('work on an existing product has its brief signed with structure', (t) => {
  for (const changeType of ['feature', 'redesign']) {
    const feature = setup(t, { changeType });
    addResearch(feature);
    const { derive, passUpTo, root, slug } = feature;
    const covers = coversFor(root, slug, 'structure');
    assert.ok([BRIEF, RESEARCH].every((id) => Object.hasOwn(covers, id)), changeType);
    assert.deepEqual(coversFor(root, slug, 'brief'), {});
    passUpTo('structure');
    const { brief, structure } = statuses(derive());
    assert.deepEqual([brief, structure], ['not-applicable', 'passed'], changeType);
    assert.equal(derive().nodes[BRIEF], 'approved');
  }
});

test('an edited brief of a new product reopens its signature and holds structure', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  const { derive, editNode, passUpTo, write, dir, decide, slug } = feature;
  editNode('requirements.json', 'REQ-pay-aaaa', { deps: [BRIEF] });
  passUpTo('verified');
  write(`${dir}/brief.md`, '# Another brief\n');
  const { nodes, checkpoints } = derive();
  assert.deepEqual([checkpoints.brief.status, checkpoints.structure.status, checkpoints.handoff.status],
    ['stale', 'blocked', 'blocked']);
  assert.deepEqual([nodes[BRIEF], nodes['REQ-pay-aaaa'], nodes['US-pay-aaaa']], ['changed', 'suspect', 'held']);

  decide(slug, 'brief');
  assert.deepEqual([derive().checkpoints.brief.status, derive().checkpoints.structure.status], ['passed', 'stale']);
  decide(slug, 'structure');
  assert.equal(derive().checkpoints.verified.status, 'passed');
});

test('a brief of a new product does not wait for a requirement, and a change there does not reopen it', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  setBriefDeps(feature, ['REQ-pay-aaaa']);
  const { derive, checkpoint, decide, editNode, slug } = feature;
  assert.deepEqual(checkpoint('brief').needs.map(({ kind, id }) => [kind, id]), [['signature', BRIEF]]);
  decide(slug, 'brief');
  assert.equal(checkpoint('brief').status, 'passed');
  editNode('requirements.json', 'REQ-pay-aaaa', { title: 'Changed' });
  assert.equal(derive().nodes[BRIEF], 'approved');
  assert.equal(checkpoint('brief').status, 'passed');
});

test('a brief of an existing product still waits for a requirement of the same checkpoint', (t) => {
  const feature = setup(t);
  setBriefDeps(feature, ['REQ-pay-aaaa']);
  const { derive, passUpTo, editNode } = feature;
  passUpTo('structure');
  editNode('requirements.json', 'REQ-pay-aaaa', { title: 'Changed' });
  assert.equal(derive().nodes[BRIEF], 'suspect');
});

test('a missing brief of a new product is named once, and a waiver lets structure go on without it', (t) => {
  const { checkpoint, decide, edit, passUpTo, slug } = setup(t, { changeType: 'greenfield' });
  edit('feature.json', (data) => { data.documents = data.documents.filter(({ kind }) => kind !== 'brief'); });
  edit('feature.json', (data) => { data.documents[0].deps = []; });
  assert.equal(checkpoint('brief').status, 'open');
  has(checkpoint('brief').missing, /There is no brief/);
  assert.ok(!checkpoint('structure').missing.some((text) => /There is no brief/.test(text)));

  passUpTo('foundation');
  decide(slug, 'brief', { decision: 'waive', reason: 'demo', expires: LATER });
  decide(slug, 'structure');
  assert.deepEqual([checkpoint('brief').status, checkpoint('structure').status], ['waived', 'passed']);
});

test('an agent signs the brief of a new product only where the policy says so', (t) => {
  const { checkpoint, decide, write, slug } = setup(t, { changeType: 'greenfield' });
  write(CONFIG, { schema: 'ux/config@1', approvals: { structure: 'agent' } });
  decide(slug, 'brief', { approver: AGENT });
  assert.equal(checkpoint('brief').status, 'awaiting-approval');
  write(CONFIG, { schema: 'ux/config@1', approvals: { brief: 'agent' } });
  assert.equal(checkpoint('brief').status, 'passed');
});

test('a feature that turns out to be a new product needs a signature for its brief', (t) => {
  const { derive, edit } = approved(t);
  edit('feature.json', (data) => { data.changeType = 'greenfield'; });
  assert.deepEqual([derive().checkpoints.brief.status, derive().checkpoints.handoff.status], ['awaiting-approval', 'blocked']);
});

test('checkpointOf depends on the type of work for a brief alone', () => {
  const doc = (kind) => ({ kind: 'DOC', scope: 'feature', data: { kind } });
  const types = ['greenfield', 'feature', 'redesign', 'bugfix', 'refactor', 'emergency', 'audit', 'unknown'];
  // An unknown type gets the strictest rules.
  const isAlone = (type) => ['greenfield', 'unknown'].includes(type);
  for (const kind of ['brief', 'research']) {
    for (const type of types) assert.equal(checkpointOf(doc(kind), type), isAlone(type) ? 'brief' : 'structure', type);
  }
  for (const type of [...types, 'project']) {
    assert.equal(checkpointOf(doc('blueprint'), type), 'structure');
    assert.equal(checkpointOf({ kind: 'SCR', scope: 'feature' }, type), 'structure');
    assert.equal(checkpointOf({ kind: 'CMP', scope: 'project' }, type), 'foundation');
    assert.equal(checkpointOf({ kind: 'CMP', scope: 'feature' }, type), 'design');
    assert.equal(checkpointOf(doc('architecture'), type), null);
  }
});

// ---- A change of the type of work

const setType = ({ edit }, type) => edit('feature.json', (data) => { data.changeType = type; });
const REJECT = { decision: 'reject', reason: 'Too vague' };
const WAIVE = { decision: 'waive', reason: 'demo', expires: LATER };

test('a rejected brief stays rejected when the type of work changes, in both directions', (t) => {
  for (const [from, first, to, second] of [
    ['greenfield', 'brief', 'feature', 'structure'], ['greenfield', 'brief', 'redesign', 'structure'],
    ['feature', 'structure', 'greenfield', 'brief'],
  ]) {
    const feature = setup(t, { changeType: from });
    const { derive, decide, write, dir, slug } = feature;
    const file = decide(slug, first, REJECT);
    setType(feature, to);
    assert.equal(derive().nodes[BRIEF], 'rejected', to);
    assert.equal(derive().checkpoints[second].status, 'rejected', to);

    // Neither an agent nor a person who was not told about it settles the rejection.
    decide(slug, second);
    assert.equal(derive().nodes[BRIEF], 'rejected', to);
    decide(slug, second, { supersedes: [file] });
    assert.equal(derive().nodes[BRIEF], 'approved', to);

    // Other content was never rejected.
    decide(slug, second, REJECT);
    write(`${dir}/brief.md`, '# Another brief\n');
    assert.equal(derive().nodes[BRIEF], 'changed', to);
  }
});

test('a rejection that a person has overridden does not come back with another type, and nothing is approved by that', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  const { derive, decide, slug } = feature;
  const file = decide(slug, 'brief', REJECT);
  decide(slug, 'brief', { supersedes: [file] });
  setType(feature, 'feature');
  assert.equal(derive().nodes[BRIEF], 'draft');
  setType(feature, 'greenfield');
  assert.equal(derive().nodes[BRIEF], 'approved');

  // The rejection is one of the current checkpoint, and the approval that overrides it is not.
  const other = setup(t);
  const rejection = other.decide(slug, 'structure', REJECT);
  setType(other, 'greenfield');
  other.decide(slug, 'brief', { supersedes: [rejection] });
  setType(other, 'feature');
  assert.equal(other.derive().nodes[BRIEF], 'draft');
  assert.equal(other.derive().nodes['REQ-pay-aaaa'], 'rejected');
});

test('a waiver holds only for the type of work it was given for', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  const { checkpoint, decide, edit, passUpTo, slug } = feature;
  edit('feature.json', (data) => { data.documents = [{ ...data.documents[1], deps: [] }]; });
  passUpTo('foundation');
  decide(slug, 'brief', WAIVE);
  decide(slug, 'structure', WAIVE);
  assert.deepEqual([checkpoint('brief').status, checkpoint('structure').status], ['waived', 'waived']);

  setType(feature, 'feature');
  assert.equal(checkpoint('structure').status, 'open');
  has(checkpoint('structure').missing, /There is no brief/);
  has(checkpoint('structure').missing, /waiver of structure does not count.*type greenfield/);
  // Nobody has to be stopped from waiving that: here the person is told what is missing.
  decide(slug, 'structure', WAIVE);
  assert.equal(checkpoint('structure').status, 'waived');
});

test('a waiver that does not name the type of work does not hold', (t) => {
  const { checkpoint, decide, slug, root } = setup(t);
  decide('project', 'foundation', { ...WAIVE, changeType: undefined });
  decide(slug, 'structure', { ...WAIVE, changeType: undefined });
  assert.equal(checkpoint('structure').status, 'awaiting-approval');
  has(checkpoint('structure').missing, /waiver of structure does not count.*does not say.*type/);
  assert.notEqual(deriveProject(root, { now: NOW }).checkpoints.foundation.status, 'waived');
  decide('project', 'foundation', WAIVE);
  assert.equal(deriveProject(root, { now: NOW }).checkpoints.foundation.status, 'waived');
});

test('an approved feature that becomes a new product needs signatures for its brief and for what is left of structure', (t) => {
  const feature = approved(t);
  const { derive, decide, write, dir, slug } = feature;
  setType(feature, 'greenfield');
  assert.deepEqual(statuses(derive()),
    { brief: 'awaiting-approval', structure: 'blocked', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
  write(`${dir}/brief.md`, '# Another brief\n');
  decide(slug, 'brief');
  const { checkpoints, problems } = derive();
  assert.deepEqual([checkpoints.brief.status, checkpoints.structure.status], ['passed', 'stale']);
  // The brief has moved, so nothing may say that it is gone.
  has(checkpoints.structure.missing, /DOC-brief-aaaa .*is signed at brief now.*request approval for structure again/);
  has(problems, /DOC-brief-aaaa .*structure.*is signed at brief now/);
  const about = [...checkpoints.structure.missing, ...problems].filter((text) => text.startsWith(BRIEF));
  assert.ok(about.every((text) => !/was removed|no longer exists/.test(text)));
  decide(slug, 'structure');
  assert.equal(derive().checkpoints.verified.status, 'passed');
  assert.deepEqual(derive().problems, []);
});

test('an unchanged brief that moves to a checkpoint of its own also reopens structure', (t) => {
  const feature = approved(t);
  setType(feature, 'greenfield');
  feature.decide(feature.slug, 'brief');
  assert.equal(feature.checkpoint('structure').status, 'stale');
});

test('a signed requirements document cannot leave structure by becoming research', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  const { checkpoint, decide, edit, passUpTo, write, dir, slug } = feature;
  const id = 'DOC-prd-aaaa';
  write(CONFIG, { schema: 'ux/config@1', approvals: { brief: 'agent' } });
  write(`${dir}/prd.md`, '# Requirements\n');
  edit('feature.json', (data) => { data.documents.push({ id, kind: 'requirements', path: `${dir}/prd.md`, deps: [] }); });
  passUpTo('verified');
  assert.equal(checkpoint('verified').status, 'passed');

  edit('feature.json', (data) => { data.documents.find((document) => document.id === id).kind = 'research'; });
  write(`${dir}/prd.md`, '# Other requirements\n');
  decide(slug, 'brief', { approver: AGENT });
  assert.deepEqual([checkpoint('brief').status, checkpoint('structure').status], ['passed', 'stale']);
  has(checkpoint('structure').missing, /DOC-prd-aaaa .*is signed at brief now/);
});

test('a document whose kind alone was edited is gone from its old checkpoint', (t) => {
  const feature = setup(t);
  const { checkpoint, decide, derive, edit, passUpTo, write, dir, slug } = feature;
  const id = 'DOC-prd-aaaa';
  const setKind = (kind) => edit('feature.json', (data) => { data.documents.find((document) => document.id === id).kind = kind; });
  write(`${dir}/prd.md`, '# Requirements\n');
  edit('feature.json', (data) => { data.documents.push({ id, kind: 'requirements', path: `${dir}/prd.md`, deps: [] }); });
  passUpTo('verified');
  assert.equal(checkpoint('verified').status, 'passed');

  setKind('prototype');
  assert.equal(checkpoint('structure').status, 'stale');
  has(checkpoint('structure').missing, /DOC-prd-aaaa was part of structure and is signed at design now/);
  has(derive().problems, /DOC-prd-aaaa was covered by a decision for structure and is signed at design now/);

  // No checkpoint of a feature signs an architecture. The document is still there.
  setKind('architecture');
  assert.equal(checkpoint('structure').status, 'stale');
  has(checkpoint('structure').missing, /DOC-prd-aaaa was part of structure and has the kind architecture now, .*correct its kind in .*feature\.json, or request/);
  has(derive().problems, /DOC-prd-aaaa was covered by a decision for structure and has a kind now that no checkpoint here signs/);
  assert.doesNotMatch(JSON.stringify(derive()), /DOC-prd-aaaa[^"]*(removed|no longer exists)/);

  // An approval without it settles that, and so does the old kind.
  decide(slug, 'structure');
  assert.equal(checkpoint('structure').status, 'passed');
  setKind('requirements');
  assert.equal(checkpoint('structure').status, 'passed');
  assert.deepEqual(derive().problems, []);
});

test('an overridden rejection does not come back when something the brief depends on changes', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  setBriefDeps(feature, ['REQ-pay-aaaa']);
  const { derive, decide, editNode, slug } = feature;
  const file = decide(slug, 'brief', REJECT);
  setType(feature, 'feature');
  decide(slug, 'structure', { supersedes: [file] });
  assert.equal(derive().nodes[BRIEF], 'approved');
  editNode('requirements.json', 'REQ-pay-aaaa', { title: 'Changed' });
  assert.equal(derive().nodes[BRIEF], 'suspect');
});

test('an approved new product that becomes a feature needs its brief signed with structure', (t) => {
  const feature = approved(t, { changeType: 'greenfield' });
  const { derive, decide, slug } = feature;
  setType(feature, 'feature');
  const { checkpoints, nodes } = derive();
  assert.deepEqual([checkpoints.brief.status, checkpoints.structure.status, checkpoints.handoff.status],
    ['not-applicable', 'stale', 'blocked']);
  // The blueprint is based on the brief, which nobody has signed as part of the structure.
  assert.deepEqual([nodes[BRIEF], nodes['DOC-blueprint-aaaa'], nodes['REQ-pay-aaaa']], ['draft', 'held', 'approved']);
  decide(slug, 'structure');
  assert.equal(derive().checkpoints.verified.status, 'passed');
  assert.deepEqual(derive().problems, []);
});

test('research that is changed, removed or added after the signature reopens the brief of a new product', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  addResearch(feature);
  feature.passUpTo('verified');
  const { derive, checkpoint, decide, edit, write, dir, slug } = feature;
  const openNeeds = () => checkpoint('brief').needs.map(({ kind, id }) => [kind, id]);
  const settle = () => {
    assert.equal(checkpoint('structure').status, 'blocked');
    decide(slug, 'brief');
    assert.equal(checkpoint('verified').status, 'passed');
  };
  write(`${dir}/research.md`, '# More research\n');
  assert.deepEqual([checkpoint('brief').status, openNeeds()], ['stale', [['changed', RESEARCH]]]);
  settle();
  edit('feature.json', (data) => { data.documents = data.documents.filter(({ id }) => id !== RESEARCH); });
  assert.deepEqual([checkpoint('brief').status, openNeeds()], ['stale', [['removed', RESEARCH]]]);
  settle();
  addResearch(feature);
  write(`${dir}/research.md`, '# Other research\n');
  assert.deepEqual(openNeeds(), [['changed', RESEARCH]]);
  settle();
  assert.deepEqual(derive().problems, []);
});

test('a rejected brief that is based on a requirement stays rejected with another type, also after an edit of that one', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  setBriefDeps(feature, ['REQ-pay-aaaa']);
  const { derive, decide, editNode, slug } = feature;
  decide(slug, 'brief', REJECT);
  editNode('requirements.json', 'REQ-pay-aaaa', { title: 'Changed' });
  assert.equal(derive().nodes[BRIEF], 'rejected');
  setType(feature, 'feature');
  assert.equal(derive().nodes[BRIEF], 'rejected');
});
