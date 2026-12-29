'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');

// Set up before the check is loaded, which keeps its own reference to this function.
const { execFileSync } = childProcess;
let gitAnswers = null;
let gitCalls = 0;
childProcess.execFileSync = (file, args, options) => {
  gitCalls += 1;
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

/** Runs the check and returns how often it called git. */
function countGitCalls(root) {
  gitCalls = 0;
  runCheck(root, { base: 'main', approvers: [] });
  return gitCalls;
}

/** A check of this many changed files in a project with this many further features, and how often it calls git. */
function changedProject(t, { files, features }) {
  const project = setup(t);
  // New in this change: features of the base are also written out from git, which would hide the growth.
  for (let i = 0; i < features; i += 1) project.addFeature(`area-${i}`);
  for (let i = 0; i < files; i += 1) project.write(`src/Page${i}.tsx`, 'x\n');
  commit(project.root);
  // Git takes much longer than the judging and would hide its growth, so its first answers are repeated.
  const answers = new Map();
  const run = () => {
    gitAnswers = answers;
    try {
      return countGitCalls(project.root);
    } finally {
      gitAnswers = null;
    }
  };
  return { run, calls: run() };
}

test('many changed files of many features are judged quickly', async (t) => {
  const grows = async (what, countsOf, size, limit) => {
    const calls = [];
    const runOf = (n) => {
      const project = changedProject(t, countsOf(n));
      calls.push(project.calls);
      return project.run;
    };
    await assertGrowsInProportion(t, what, runOf, size, limit);
    assert.equal(calls[1], calls[0], `${what}: git is not called for each of them`);
  };
  await grows('400 changed files', (files) => ({ files, features: 0 }), 400, 250);
  // The fixture has a feature, too.
  await grows('16 features', (features) => ({ files: 20, features: features - 1 }), 16, 400);
});

test('features of the merge base do not add calls of git', (t) => {
  const [one, many] = [0, 15].map((features) => {
    const project = setup(t, {
      prepare: (p) => {
        for (let i = 0; i < features; i += 1) p.addFeature(`area-${i}`);
      },
    });
    editForm(project);
    commit(project.root);
    return countGitCalls(project.root);
  });
  assert.ok(one > 0);
  assert.equal(many, one);
});
