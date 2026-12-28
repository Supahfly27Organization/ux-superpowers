'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { coversFor, deriveProject } = require('../scripts/lib/derive.cjs');
const { canonicalJson, hashFile, sha256 } = require('../scripts/lib/hash.cjs');
const { checkRule } = require('../scripts/lib/gates.cjs');
const { makeNode, nodesFile, assertGrowsInProportion } = require('./helpers.cjs');
const { NOW, LATER, CONFIG, setup, approved, statuses, has } = require('./derive-helpers.cjs');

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

test('evidence with thousands of sources is compared quickly', async (t) => {
  /** Compares the evidence about `size` files, a fifteenth of which have a component. */
  const comparison = (size) => {
    const files = Array.from({ length: size }, (_, i) => `src/components/part-${i}/Component.tsx`);
    const nodes = files.slice(-size / 15).map((file, i) => ({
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
    return () => assert.deepEqual(checkRule({ check: 'evidence', name: 'frontend-review' }, state).needs, []);
  };
  await assertGrowsInProportion(t, '3000 sources', comparison(3000), comparison(6000), 300);
});
