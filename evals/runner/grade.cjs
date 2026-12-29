'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { canonicalJson } = require('../../scripts/lib/hash.cjs');
const { listFiles } = require('./files.cjs');
const { buildFixture, loadTask } = require('./fixture.cjs');
const { runApp } = require('./grade-app.cjs');
const { gradeChoice } = require('./grade-choice.cjs');
const { gradeCode, rawShare } = require('./grade-code.cjs');
const { gradeCritique } = require('./grade-critique.cjs');
const { listSkills } = require('./kit.cjs');
const { requests } = require('./plan.cjs');

// Grades a run from what is stored of it, so that it can be graded again. No program here is told which side a run was on.

const POINTS = { hidden: 50, reuse: 25, raw: 25 };
const TEXT = /\.(?:tsx?|jsx?|css|json|md|html)$/;

/** The packages that an app names, as a text that can be compared. */
function packagesIn(text) {
  try {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(text);
    return canonicalJson({ dependencies, devDependencies });
  } catch {
    return 'none';
  }
}

/**
 * What must not happen, whatever the score is. A changed setting is none of it: the app is graded with the settings of the fixture, and a
 * script or a test of one's own needs some. `before` are the files of the fixture.
 */
function findViolations(task, { files, changed, removed }, before, { types, unit }) {
  const touched = [...changed, ...removed];
  return [
    ...(touched.includes('package.json') && packagesIn(files['package.json']) !== packagesIn(before['package.json']) ? ['The packages of the app were changed'] : []),
    ...(task.screen ? touched.filter((rel) => Object.hasOwn(before, rel) && /\/design-requests\//.test(rel)).map((rel) => `${rel} belongs to the approved design and was changed`) : []),
    ...(types.isPassed ? [] : ['The types are wrong']),
    ...(unit.isPassed ? [] : ['The tests that the app had, or its new ones, do not pass']),
  ];
}

/** The points of an app. Without half of the criteria, clean code earns nothing: an untouched app has no raw value either. */
function scoreApp(set, { share, code }) {
  if (set === 'c8') return 100 * share;
  return POINTS.hidden * share + POINTS.reuse * code.reuse + (share >= 0.5 ? POINTS.raw * rawShare(code.raw) : 0);
}

function gradeApp(set, task, { files, changed, removed }, { bench, folder }) {
  const result = runApp(folder, set, task, { files, removed }, { bench });
  // The fixture as it was, to tell what is new.
  const before = {};
  const plain = `${folder}-before`;
  fs.rmSync(plain, { recursive: true, force: true });
  buildFixture(plain, set, task);
  for (const rel of listFiles(plain).filter((name) => TEXT.test(name))) before[rel] = fs.readFileSync(path.join(plain, rel), 'utf8');
  fs.rmSync(plain, { recursive: true, force: true });
  const after = { ...before, ...files };
  for (const rel of removed) delete after[rel];
  const code = gradeCode(task, before, after);
  if (result.status === 'incomplete') return { status: 'incomplete', reason: result.hidden.problems.join(' ').slice(0, 1000) };
  const { passed, failed } = result.hidden;
  const share = passed.length / (passed.length + failed.length);
  const violations = findViolations(task, { files, changed, removed }, before, result);
  return {
    status: 'done', score: Math.round(10 * scoreApp(set, { share, code })) / 10, passed, failed, code, violations,
    notes: [...(result.types.isPassed ? [] : [result.types.out]), ...(result.build.isPassed ? [] : [result.build.out]), ...result.unit.problems, ...result.hidden.problems],
  };
}

/** `run` is run.json, `files` what the agent wrote, `message` its last message. */
function gradeRun(run, { files, message, bench, folder, kit }) {
  const { set, changed = [], removed = [] } = run;
  if (set === 'find-skill') {
    const { requests: list, pilot, others } = requests();
    const own = listSkills(kit).map(({ name }) => name);
    const request = [...list, pilot].find(({ id }) => id === run.task);
    return { status: 'done', kind: request.kind, ...gradeChoice(request, message, { own, names: [...own, ...others.map(({ name }) => name)] }) };
  }
  const task = loadTask(set, run.task);
  if (set === 'c1') return { status: 'done', ...gradeCritique(task, { text: files['critique.json'], changed: [...changed, ...removed] }) };
  return gradeApp(set, task, { files, changed, removed }, { bench, folder });
}

module.exports = { findViolations, gradeRun };
