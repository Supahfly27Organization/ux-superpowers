'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { classify, openIssues } = require('../scripts/lib/mapping.cjs');
const { findRoot, uxCommand } = require('../scripts/lib/paths.cjs');
const { makeFeature, makeApprovedFeature, makeNode } = require('./helpers.cjs');

const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
const CONFIG = 'docs/ux-superpowers/config.json';
const UI = { include: ['**/*.tsx', '**/*.html'], exclude: ['**/*.test.*'] };
const IGNORES_CASE = process.platform === 'win32' || process.platform === 'darwin';

/** A feature (sources: src/**) in a project that has UI globs, removed after the test. */
function setup(t, { make = makeFeature, ...options } = {}) {
  const feature = make(options);
  t.after(feature.cleanup);
  feature.write(CONFIG, { schema: 'ux/config@1', ui: UI });
  return feature;
}

const at = (feature, rel) => path.join(feature.root, rel);
const look = (feature, rel) => classify(feature.root, at(feature, rel));
const issuesFor = (feature, rel) => openIssues(feature.root, look(feature, rel));
const result = (kind, features = [], components = []) => ({ kind, features, components });

const addSharedButton = (feature) =>
  feature.addNodes(
    'components.json',
    [makeNode('PCMP-button-aaaa', ['CMP-button-aaaa'], { files: ['src/ui/Button.tsx'] })],
    'project',
  );

// ---- classify

test('a backend file is not-ui even inside a feature source glob', (t) => {
  const feature = setup(t);
  assert.deepEqual(look(feature, 'src/api/orders.ts'), result('not-ui'));
  assert.deepEqual(issuesFor(feature, 'src/api/orders.ts'), []);
});

test('a file that is not UI is classified without loading any feature', (t) => {
  const feature = setup(t);
  const readdir = t.mock.method(fs, 'readdirSync');
  look(feature, 'src/api/orders.ts');
  look(feature, 'src/PayForm.test.tsx');
  assert.equal(readdir.mock.callCount(), 0);
});

test('an excluded file and a project without UI globs are not-ui', (t) => {
  const feature = setup(t);
  assert.deepEqual(look(feature, 'src/PayForm.test.tsx'), result('not-ui'));
  feature.write(CONFIG, { schema: 'ux/config@1' });
  assert.deepEqual(look(feature, 'src/PayForm.tsx'), result('not-ui'));
});

test('a file outside the project root is not-ui, although the globs would match it', (t) => {
  const feature = setup(t);
  const outside = path.join(path.dirname(feature.root), 'elsewhere', 'Card.tsx');
  assert.deepEqual(classify(feature.root, outside), result('not-ui'));
  if (process.platform === 'win32') {
    const otherDrive = feature.root.toLowerCase().startsWith('q:') ? 'R:\\app\\Card.tsx' : 'Q:\\app\\Card.tsx';
    assert.deepEqual(classify(feature.root, otherDrive), result('not-ui'));
  }
});

test('a file of a feature component maps to that component and feature', (t) => {
  const feature = setup(t);
  assert.deepEqual(look(feature, 'src/PayForm.tsx'), result('component', ['checkout'], ['PCMP-payform-aaaa']));
});

test('a component wins over the source globs of other features', (t) => {
  const feature = setup(t);
  feature.addFeature('refunds');
  feature.edit('design.json', (data) => { data.nodes = []; }, 'refunds');
  feature.edit('handoff.json', (data) => { data.nodes = []; }, 'refunds');
  assert.deepEqual(look(feature, 'src/PayForm.tsx').features, ['checkout']);
});

test('a shared button maps to its component, not to every feature that uses it', (t) => {
  const feature = setup(t);
  feature.addFeature('refunds');
  addSharedButton(feature);
  assert.deepEqual(look(feature, 'src/ui/Button.tsx'), result('component', [], ['PCMP-button-aaaa']));
});

test('a UI file without a component maps to the features whose sources match', (t) => {
  const feature = setup(t);
  feature.addFeature('refunds');
  assert.deepEqual(look(feature, 'src/Summary.tsx'), result('feature', ['checkout', 'refunds']));
});

test('an unmapped UI file is unknown-ui', (t) => {
  const feature = setup(t);
  assert.deepEqual(look(feature, 'admin/Panel.tsx'), result('unknown-ui'));
  assert.deepEqual(issuesFor(feature, 'admin/Panel.tsx'), []);
});

test('half-edited files neither crash nor change where other files map', (t) => {
  const feature = setup(t);
  feature.addFeature('refunds');
  feature.write('docs/ux-superpowers/features/refunds/feature.json', '{ "schema": ');
  feature.write('docs/ux-superpowers/features/refunds/handoff.json', '{ "nodes": [');
  assert.deepEqual(look(feature, 'src/Summary.tsx'), result('feature', ['checkout']));
  assert.deepEqual(look(feature, 'src/api/orders.ts'), result('not-ui'));
});

test('src\\ui\\Écran de paiement.tsx maps like its forward-slash form', { skip: process.platform !== 'win32' }, (t) => {
  const feature = setup(t);
  feature.editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['src/ui/Écran de paiement.tsx'] });
  const backslashed = `${feature.root}\\src\\ui\\Écran de paiement.tsx`;
  const expected = result('component', ['checkout'], ['PCMP-payform-aaaa']);
  assert.deepEqual(classify(feature.root, backslashed), expected);
  assert.deepEqual(classify(feature.root, backslashed.replaceAll('\\', '/')), expected);
});

test('different letter case maps to the same component on Windows and macOS', { skip: !IGNORES_CASE }, (t) => {
  const feature = setup(t);
  const shouted = at(feature, 'src/PayForm.tsx').toUpperCase();
  assert.deepEqual(classify(feature.root, shouted), result('component', ['checkout'], ['PCMP-payform-aaaa']));
});

test('a root found from the file works for a worktree inside another project', (t) => {
  const feature = setup(t);
  feature.write('.worktrees/pay/docs/ux-superpowers/config.json', { schema: 'ux/config@1', ui: UI });
  const file = at(feature, '.worktrees/pay/src/Card.tsx');
  assert.deepEqual(classify(findRoot(file), file), result('unknown-ui'));
});

// ---- Records and approved artifacts

test('files in record folders are records, whether they exist or not', (t) => {
  const feature = setup(t);
  for (const rel of [
    `${feature.dir}/decisions/new.json`,
    `${feature.dir}/evidence/new.json`,
    `${feature.dir}/findings/new.json`,
    'docs/ux-superpowers/project/decisions/new.json',
  ]) {
    assert.equal(look(feature, rel).kind, 'record', rel);
  }
});

test('source folders with the same names as record folders are not records', (t) => {
  const feature = setup(t);
  assert.equal(look(feature, 'server/decisions/policy.py').kind, 'not-ui');
  assert.equal(look(feature, 'src/evidence/Viewer.tsx').kind, 'feature');
});

test('an artifact with an approved node is approved-artifact', (t) => {
  const feature = setup(t, { make: makeApprovedFeature });
  assert.deepEqual(look(feature, `${feature.dir}/screens.json`), result('approved-artifact', ['checkout']));
  assert.deepEqual(look(feature, `${feature.dir}/brief.md`), result('approved-artifact', ['checkout']));
  assert.deepEqual(look(feature, 'docs/ux-superpowers/project/tokens.json'), result('approved-artifact', ['project']));
});

test('an approved prototype kept with the artifacts is approved-artifact', (t) => {
  const feature = setup(t);
  const prototype = `${feature.dir}/pay.html`;
  feature.write(prototype, '<form>Pay</form>\n');
  feature.editNode('design.json', 'PROTO-pay-aaaa', { files: [prototype] });
  feature.passUpTo('design');
  assert.deepEqual(look(feature, prototype), result('approved-artifact', ['checkout']));
});

test('an approved wireframe kept with the artifacts is approved-artifact', (t) => {
  const feature = setup(t);
  const wireframe = `${feature.dir}/wireframes/pay.html`;
  feature.write(wireframe, '<p>Pay</p>\n');
  feature.addNodes('screens.json', [makeNode('WIRE-pay-aaaa', ['SCR-pay-aaaa'], { files: [wireframe] })]);
  feature.passUpTo('structure');
  assert.deepEqual(look(feature, wireframe), result('approved-artifact', ['checkout']));
});

test('a feature folder written in another letter case is still approved-artifact', { skip: !IGNORES_CASE }, (t) => {
  const feature = setup(t, { make: makeApprovedFeature });
  const rel = 'docs/ux-superpowers/features/CheckOut/screens.json';
  assert.deepEqual(look(feature, rel), result('approved-artifact', ['checkout']));
});

test('an artifact without approval, or half-edited, is not-ui even when the UI globs match it', (t) => {
  const feature = setup(t);
  feature.write(`${feature.dir}/sketch.html`, '<p>draft</p>\n');
  assert.deepEqual(look(feature, `${feature.dir}/sketch.html`), result('not-ui'));
  assert.deepEqual(look(feature, `${feature.dir}/screens.json`), result('not-ui'));
  feature.write(`${feature.dir}/screens.json`, '{ "nodes": [');
  assert.deepEqual(look(feature, `${feature.dir}/screens.json`), result('not-ui'));
});

// ---- openIssues

test('openIssues.next contains the exact ux command to run', (t) => {
  const feature = setup(t);
  feature.passUpTo('foundation');
  const [issue, ...others] = issuesFor(feature, 'src/PayForm.tsx');
  assert.deepEqual(others, []);
  assert.equal(issue.feature, 'checkout');
  assert.equal(issue.checkpoint, 'handoff');
  assert.match(issue.message, /checkout.*structure/s);
  const script = path.resolve(__dirname, '..', 'scripts', 'ux.cjs').replaceAll('\\', '/');
  assert.equal(issue.next, `node "${script}" request checkout structure`);
  assert.equal(issue.next, uxCommand('request checkout structure'));
});

test('next names the foundation when unapproved shared nodes hold the feature up', (t) => {
  const feature = setup(t);
  assert.equal(issuesFor(feature, 'src/PayForm.tsx')[0].next, uxCommand('request project foundation'));
});

test('next moves on to the earliest checkpoint that has not passed', (t) => {
  const feature = setup(t);
  feature.passUpTo('design');
  assert.equal(issuesFor(feature, 'src/PayForm.tsx')[0].next, uxCommand('request checkout handoff'));
});

test('next asks for the status when a checkpoint is not ready for a request', (t) => {
  const feature = setup(t);
  feature.passUpTo('structure');
  assert.equal(issuesFor(feature, 'src/PayForm.tsx')[0].next, uxCommand('status checkout'));
});

test('an approved feature has no open issues', (t) => {
  const feature = setup(t, { make: makeApprovedFeature });
  assert.deepEqual(issuesFor(feature, 'src/PayForm.tsx'), []);
});

test('a bugfix change has no open issues for handoff', (t) => {
  const feature = setup(t, { changeType: 'bugfix' });
  assert.equal(look(feature, 'src/PayForm.tsx').kind, 'component');
  assert.deepEqual(issuesFor(feature, 'src/PayForm.tsx'), []);
});

test('an unapproved shared component is an open foundation issue', (t) => {
  const feature = setup(t);
  addSharedButton(feature);
  const [issue, ...others] = issuesFor(feature, 'src/ui/Button.tsx');
  assert.deepEqual(others, []);
  assert.equal(issue.feature, 'project');
  assert.equal(issue.checkpoint, 'foundation');
  assert.match(issue.message, /PCMP-button-aaaa/);
  assert.equal(issue.next, uxCommand('request project foundation'));

  feature.passUpTo('foundation');
  assert.deepEqual(issuesFor(feature, 'src/ui/Button.tsx'), []);
});

test('a waived foundation releases its shared components', (t) => {
  const feature = setup(t);
  addSharedButton(feature);
  feature.decide('project', 'foundation', { decision: 'waive', reason: 'Trial', expires: '2100-01-01T00:00:00.000Z' });
  assert.deepEqual(issuesFor(feature, 'src/ui/Button.tsx'), []);
});

test('next names the foundation when the handoff waits for the architecture', (t) => {
  const feature = setup(t);
  feature.passUpTo('design');
  feature.write('docs/ux-superpowers/project/frontend-architecture.md', '# Frontend architecture, revised\n');
  assert.equal(issuesFor(feature, 'src/PayForm.tsx')[0].next, uxCommand('status'));
});

// ---- Feature names that are also record folder names

for (const slug of ['decisions', 'evidence', 'findings']) {
  test(`the artifacts of a feature called ${slug} are not records, but its record files are`, (t) => {
    const feature = setup(t, { slug });
    assert.equal(look(feature, `${feature.dir}/screens.json`).kind, 'not-ui');
    assert.equal(look(feature, `${feature.dir}/brief.md`).kind, 'not-ui');
    for (const folder of ['decisions', 'evidence', 'findings']) {
      assert.equal(look(feature, `${feature.dir}/${folder}/new.json`).kind, 'record', folder);
    }
  });
}

// ---- Redesigns of existing components

/** An approved checkout, and a second feature over the same files that has no component yet. */
function withSecondFeature(t, type) {
  const feature = setup(t, { make: makeApprovedFeature });
  feature.addFeature('refresh', type);
  feature.removeNode('handoff.json', 'PCMP-payform-aaaa', 'refresh');
  return feature;
}

test('a redesign of an existing component is reported', (t) => {
  const feature = withSecondFeature(t, 'redesign');
  assert.deepEqual(look(feature, 'src/PayForm.tsx'), result('component', ['checkout', 'refresh'], ['PCMP-payform-aaaa']));
  const issues = issuesFor(feature, 'src/PayForm.tsx');
  assert.deepEqual(issues.map((issue) => issue.feature), ['refresh']);
  assert.equal(issues[0].checkpoint, 'handoff');
});

test('the owner of the component comes before a redesign', (t) => {
  const feature = setup(t);
  feature.addFeature('aaa-refresh', 'redesign');
  feature.removeNode('handoff.json', 'PCMP-payform-aaaa', 'aaa-refresh');
  assert.deepEqual(look(feature, 'src/PayForm.tsx').features, ['checkout', 'aaa-refresh']);
});

test('a second feature that is not a redesign is not reported for an existing component', (t) => {
  const feature = withSecondFeature(t, 'feature');
  assert.deepEqual(look(feature, 'src/PayForm.tsx').features, ['checkout']);
  assert.deepEqual(issuesFor(feature, 'src/PayForm.tsx'), []);
});

test('an open redesign of an approved shared component is reported', (t) => {
  const feature = withSecondFeature(t, 'redesign');
  addSharedButton(feature);
  feature.decide('project', 'foundation');
  assert.deepEqual(look(feature, 'src/ui/Button.tsx'), result('component', ['refresh'], ['PCMP-button-aaaa']));
  assert.deepEqual(issuesFor(feature, 'src/ui/Button.tsx').map((issue) => issue.feature), ['refresh']);
});

test('a redesign whose handoff has passed is not reported', (t) => {
  const feature = withSecondFeature(t, 'redesign');
  const contract = makeNode('PCMP-refresh-aaaa', ['CMP-payform-aaaa'], { files: ['src/PayForm.tsx'] });
  feature.addNodes('handoff.json', [contract], 'refresh');
  feature.passUpTo('handoff', 'refresh');
  assert.deepEqual(issuesFor(feature, 'src/PayForm.tsx'), []);
});

test('a new product is asked for its brief first, and a signed brief alone opens no code', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  const [first] = issuesFor(feature, 'src/New.tsx');
  assert.match(first.message, /its brief checkpoint is awaiting-approval/);
  assert.equal(first.next, uxCommand('request checkout brief'));

  feature.decide('checkout', 'brief');
  const [second] = issuesFor(feature, 'src/New.tsx');
  assert.match(second.message, /its structure checkpoint is awaiting-approval/);
  // The look comes before the signature, and `ux status` says the same.
  const stepOf = () => {
    const { next } = issuesFor(feature, 'src/New.tsx')[0];
    const { stdout } = spawnSync(process.execPath, [UX, 'status', 'checkout'], { cwd: feature.root, encoding: 'utf8' });
    assert.equal(/^Next: (.*)$/m.exec(stdout)[1], next);
    return next;
  };
  assert.match(stepOf(), /^make project\/system\.html.*before anybody signs the structure$/);
  feature.write('docs/ux-superpowers/project/system.html', '<!doctype html>\n');
  // The screen uses a shared button that nobody has signed yet.
  assert.equal(stepOf(), uxCommand('request project foundation'));
  feature.decide('project', 'foundation');
  assert.equal(issuesFor(feature, 'src/New.tsx')[0].next, uxCommand('request checkout structure'));
});
