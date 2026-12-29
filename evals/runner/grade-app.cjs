'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { judgeUnitReport } = require('../../scripts/lib/unit-report.cjs');
const { judgeReport } = require('../../scripts/lib/web-report.cjs');
const { EVALS, copyFolder, readJson, runNode, writeFile } = require('./files.cjs');
const { buildFixture, taskFolder } = require('./fixture.cjs');

// Runs a finished app: types, build, its own tests, and the hidden tests in a browser. `bench` is the folder with the installed packages.

/** Files that decide how the app is built and tested. The app is graded with those of the fixture. */
const SETTINGS = ['package.json', '.npmrc', 'tsconfig.json', 'vite.config.ts'];

const programs = (bench) => ({
  tsc: path.join(bench, 'node_modules/typescript/bin/tsc'),
  vite: path.join(bench, 'node_modules/vite/bin/vite.js'),
  vitest: path.join(bench, 'node_modules/vitest/vitest.mjs'),
  playwright: path.join(bench, 'node_modules/@playwright/test/cli.js'),
});

/** A port that nothing uses now. */
function findPort() {
  const code = "const s = require('node:net').createServer(); s.listen(0, () => { console.log(s.address().port); s.close(); })";
  return runNode(['-e', code], { cwd: EVALS }).out.trim();
}

function readReport(file) {
  try {
    return readJson(file);
  } catch {
    return null;
  }
}

/**
 * What a report of Playwright says about the hidden criteria: {status, passed, failed}. A run that says nothing, such as one without a
 * browser, is "incomplete" and no failure of the app.
 */
function readHidden(report, ids) {
  const { verdict, tests, problems } = judgeReport(report, { required: ids, newestSource: 0 });
  const withStatus = (...wanted) => ids.filter((id) => wanted.includes(tests[id]));
  // Playwright stops the whole run when a hidden file does not load. That is a fault of ours, too.
  if (verdict === 'blocked') return { status: 'incomplete', passed: [], failed: [], problems };
  return { status: 'done', passed: withStatus('passed'), failed: withStatus('failed', 'missing'), problems: problems.slice(0, 30) };
}

/** Whether the tests that the app had before still pass. */
function readUnit(report, exitCode) {
  const { verdict, problems } = judgeUnitReport(report, { newestSource: 0, exitCode });
  return { isPassed: verdict === 'pass', problems: problems.slice(0, 10) };
}

/** Builds the folder that is graded: the fixture, with what the agent changed, but with the settings and the old tests of the fixture. */
function assemble(root, set, task, { files, removed = [] }) {
  fs.rmSync(root, { recursive: true, force: true });
  buildFixture(root, set, task);
  const isKept = (rel) => SETTINGS.includes(rel) || (/\.test\.tsx?$/.test(rel) && fs.existsSync(path.join(root, rel)));
  for (const rel of removed) if (!isKept(rel)) fs.rmSync(path.join(root, rel), { force: true });
  for (const [rel, content] of Object.entries(files)) if (!isKept(rel)) writeFile(path.join(root, rel), content);
}

/** Copies the hidden tests into the folder. This happens only after the agent has finished, in a copy that it never sees. */
function addHidden(root, set, task) {
  const hidden = path.join(root, 'hidden');
  copyFolder(path.join(EVALS, 'scenarios/support'), hidden);
  for (const file of fs.readdirSync(path.join(EVALS, 'scenarios', set)).filter((name) => name.endsWith('.ts'))) {
    fs.copyFileSync(path.join(EVALS, 'scenarios', set, file), path.join(hidden, file));
  }
  for (const file of ['hidden.spec.ts', 'export.html', 'task.json']) {
    const from = path.join(taskFolder(set, task.name), file);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(hidden, file));
  }
  return hidden;
}

/** Gives {status, types, build, unit, hidden}. `result` is {files: {path: content}, removed: [path]}. */
function runApp(root, set, task, result, { bench }) {
  assemble(root, set, task, result);
  const run = programs(bench);
  const ids = Object.keys(task.hidden);
  const types = runNode([run.tsc], { cwd: root });
  const build = runNode([run.vite, 'build'], { cwd: root });
  const unitFile = path.join(root, 'unit.json');
  const unitRun = runNode([run.vitest, 'run', '--reporter=json', `--outputFile=${unitFile}`], { cwd: root });
  const base = {
    types: { isPassed: types.exit === 0, out: types.out.slice(0, 2000) },
    build: { isPassed: build.exit === 0, out: build.exit ? build.out.slice(-2000) : '' },
    unit: readUnit(readReport(unitFile), unitRun.exit),
  };
  if (build.exit !== 0) return { status: 'done', ...base, hidden: { status: 'done', passed: [], failed: ids, problems: ['The app cannot be built'] } };
  const hidden = addHidden(root, set, task);
  const reportFile = path.join(root, 'hidden.json');
  const { out } = runNode([run.playwright, 'test', '--config', path.join(hidden, 'playwright.config.ts'), '--reporter=json'], {
    cwd: root, timeout: 600_000, env: { PLAYWRIGHT_JSON_OUTPUT_FILE: reportFile, EVAL_PORT: findPort(), EVAL_VITE: run.vite },
  });
  const report = readReport(reportFile);
  const found = report ? readHidden(report, ids) : { status: 'incomplete', passed: [], failed: [], problems: [`Playwright wrote no report: ${out.slice(0, 500)}`] };
  return { status: found.status, ...base, hidden: found };
}

module.exports = { SETTINGS, assemble, readHidden, readUnit, runApp };
