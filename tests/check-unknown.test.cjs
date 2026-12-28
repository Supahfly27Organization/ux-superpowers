'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { runCheck } = require('../scripts/lib/check.cjs');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { quickest } = require('./helpers.cjs');
const {
  CONFIG, UI, FORM, commit, setup, check, assertClean, assertReported, editForm,
} = require('./check-helpers.cjs');

// ---- unknown UI files, external approval and speed

test('an unknown UI file follows ui.unknown, which never goes beyond enforcement', (t) => {
  const cases = [['block', 'block', 'errors'], ['block', 'warn', 'warnings'], ['warn', 'block', 'warnings']];
  for (const [unknown, enforcement, kind] of cases) {
    const project = setup(t, { config: { enforcement, ui: { unknown } } });
    project.write('pages/About.tsx', 'x\n');
    const result = check(project);
    assertReported(result, kind, 'pages/About.tsx', 'no feature', uxCommand('feature <slug>'));
    assert.equal(result.ok, kind === 'warnings');
  }
  for (const config of [{ enforcement: 'block', ui: { unknown: 'off' } }, { enforcement: 'off', ui: { unknown: 'block' } }]) {
    const silent = setup(t, { config });
    silent.write('pages/About.tsx', 'x\n');
    assertClean(check(silent));
  }
});

test('an audit does not speak for a file, also not through a component it lists', (t) => {
  const config = { enforcement: 'block', ui: { unknown: 'block' } };
  const audit = (p) => p.edit('feature.json', (data) => { data.changeType = 'audit'; });
  const before = setup(t, { config, prepare: audit });
  editForm(before);
  assertReported(check(before), 'errors', FORM, 'no feature');

  // Turning the designed feature into an audit takes its claim away.
  const switched = setup(t, { config });
  audit(switched);
  editForm(switched);
  const result = check(switched);
  assertReported(result, 'errors', FORM, 'was part of the feature checkout');
  assertReported(result, 'warnings', 'changeType', 'rules it is judged by');
});

test('deleting a UI file that no feature claims is not unknown UI', (t) => {
  const project = setup(t, {
    config: { enforcement: 'block', ui: { unknown: 'block' } },
    prepare: (p) => p.write('pages/Old.tsx', 'x\n'),
  });
  project.remove('pages/Old.tsx');
  assertClean(check(project));
});

test('a deleted file of an unverified feature is still reported', (t) => {
  const project = setup(t);
  project.remove(FORM);
  assertReported(check(project), 'errors', FORM, 'verified');
});

test('external-verified needs the names of the approving reviewers', (t) => {
  const approvals = { releaseAssurance: 'external-verified' };
  const project = setup(t, { config: { approvals } });
  for (const approvers of [[], ['', ' ']]) {
    assertReported(check(project, approvers), 'errors', CONFIG, '--approvers', uxCommand('check'));
  }
  assertClean(check(project, ['sam']));
});

test('many changed files of many features are judged quickly', async (t) => {
  const project = setup(t, {
    prepare: (p) => {
      for (let i = 0; i < 15; i += 1) p.addFeature(`area-${i}`);
    },
  });
  for (let i = 0; i < 60; i += 1) project.write(`src/Page${i}.tsx`, 'x\n');
  commit(project.root);
  const took = await quickest(() => runCheck(project.root, { base: 'main', approvers: [] }));
  t.diagnostic(`60 files, 16 features: ${took} ms`);
  assert.ok(took < 4000, `took ${took} ms`);
});
