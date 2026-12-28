'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');

// Set up before the check is loaded, which keeps its own reference to this function.
const { execFileSync } = childProcess;
let gitAnswers = null;
childProcess.execFileSync = (file, args, options) => {
  if (!gitAnswers) return execFileSync(file, args, options);
  const key = JSON.stringify([args, String(options.input)]);
  if (!gitAnswers.has(key)) gitAnswers.set(key, execFileSync(file, args, options));
  return gitAnswers.get(key);
};
const { runCheck } = require('../scripts/lib/check.cjs');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { assertGrowsInProportion } = require('./helpers.cjs');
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

/** A check of this many changed files in a project with this many further features, and how often it calls git. */
function changedProject(t, { files, features }) {
  const project = setup(t);
  // New in this change: features of the base are also written out from git, which would hide the growth.
  for (let i = 0; i < features; i += 1) project.addFeature(`area-${i}`);
  for (let i = 0; i < files; i += 1) project.write(`src/Page${i}.tsx`, 'x\n');
  commit(project.root);
  // Git takes much longer than the judging and would hide its growth, so its first answers are repeated.
  const answers = new Map();
  let calls = 0;
  const run = () => {
    gitAnswers = answers;
    calls = 0;
    try {
      runCheck(project.root, { base: 'main', approvers: [] });
    } finally {
      gitAnswers = null;
    }
  };
  run();
  return { run, calls };
}

test('many changed files of many features are judged quickly', async (t) => {
  const grows = async (what, size, doubled) => {
    const [small, large] = [size, doubled].map((counts) => changedProject(t, counts));
    assert.equal(large.calls, small.calls, `${what}: git is not called for each of them`);
    await assertGrowsInProportion(t, what, small.run, large.run);
  };
  await grows('300 changed files', { files: 300, features: 0 }, { files: 600, features: 0 });
  // With the feature of the fixture, 8 features and 16.
  await grows('8 features', { files: 20, features: 7 }, { files: 20, features: 15 });
});
