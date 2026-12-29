'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { findFiles, pathKey, quotedPath, realPath, toRel, uxCommand } = require('./paths.cjs');
const { assertSources, findNewest, findWrongTime, list, readReport, refuseReport, settleVerdict, show } = require('./report-file.cjs');
const { cleanText } = require('./text.cjs');

// The verdict of the unit and component tests, computed from the JSON report of Vitest or Jest. Both write
// the same form. It leaves out much: the version, the options of the run and the files that were not run.
// What the files of the project can tell about that is looked up there.

const MAX_LISTED = 20;
const MAX_FILES = 5;
/** Test files above this size are generated, and nobody marked a test in them by hand. */
const MAX_TEST_BYTES = 1024 * 1024;
/** The name of each tool, and the command that writes its report. */
const TOOLS = {
  vitest: { name: 'Vitest', run: 'npx --no-install vitest run --reporter=json --outputFile=' },
  jest: { name: 'Jest', run: 'npx --no-install jest --ci --json --outputFile=' },
};
const NOT_RUN = ['skipped', 'pending', 'disabled'];
/** What Jest and Vitest say about a file in which nothing went wrong. */
const GOOD_FILES = ['passed', 'focused', 'skipped'];
/** What is said about a test, by its outcome. */
const OUTCOMES = {
  failed: 'failed',
  flaky: 'passed only when it was repeated',
  'expected-to-fail': 'is expected to fail, so it shows that something does not work',
  todo: 'is only planned. Write it, or take it out',
  skipped: 'did not run. Another test may have .only, or the run was limited by name',
};

const TEST_FILE = /^(.+)\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const IN_TESTS_FOLDER = /(?:^|\/)__tests__\/(?:.*\/)?[^/]+\.[cm]?[jt]sx?$/;
/** A test for a browser: it names its tool, or takes a page from it through a file of the project. */
const BROWSER_TEST = /@playwright\/test|\bcypress\b|\(\s*\{[^{}()]{0,200}\b(?:page|context|browser|request)\b[^{}()]{0,200}\}\s*\)\s*=>/;
const EXPECTED_TO_FAIL = /\b(?:test|it)(?:\s*\.\s*\w+){0,4}\s*\.\s*(?:fails|failing)\b/;

/** A time that a date can hold. */
const isTime = (value) => typeof value === 'number' && Math.abs(value) <= 8.64e15;
const isUnitReport = (report) => Array.isArray(report?.testResults) && isTime(report.startTime) && Object.hasOwn(report, 'success');
const toolOf = (report) => (Object.hasOwn(report, 'numRuntimeErrorTestSuites') ? 'jest' : 'vitest');

/** "passed" or a key of OUTCOMES. Only a test that passed the first time has passed. */
function outcomeOf(test) {
  const status = test?.status;
  if (NOT_RUN.includes(status)) return 'skipped';
  if (status === 'todo') return 'todo';
  if (status !== 'passed') return 'failed';
  if (test.failing === true) return 'expected-to-fail';
  // Jest counts the attempts, Vitest keeps the errors of the earlier ones.
  const isClean = Array.isArray(test.failureMessages) && !test.failureMessages.length && !(test.invocations > 1);
  return isClean ? 'passed' : 'flaky';
}

function nameFiles(files) {
  const more = files.length > MAX_FILES ? ` and ${files.length - MAX_FILES} more` : '';
  return cleanText(files.slice(0, MAX_FILES).join(', '), 1000) + more;
}

/** What is wrong with the snapshots: a new or replaced one was compared with nothing. */
function findWrongSnapshots({ snapshot }) {
  const { added, updated, didUpdate } = snapshot ?? {};
  if (!Number.isInteger(added) || !Number.isInteger(updated)) {
    return ['The report does not say whether snapshots were written: use Vitest 2.1 or later'];
  }
  if (updated || didUpdate === true) return ['Snapshots were replaced during the run: look at what changed in them, and run the tests again without -u'];
  if (!added) return [];
  return [`${added} new snapshot${added > 1 ? 's were' : ' was'} written during the run and compared with nothing: `
    + 'read what is in them, and run the tests again'];
}

/** What failed in a test file besides its tests: it could not be loaded, a hook threw, or the run ended before it. */
function findFileProblem(file, outcomes) {
  if (GOOD_FILES.includes(file?.status) || outcomes.includes('failed')) return null;
  const message = show(file?.message, 300);
  return `${show(file?.name) || 'A test file'} ${message ? `failed outside its tests: "${message}"` : 'did not finish'}`;
}

/**
 * Computes the verdict from the single tests. The totals and the exit code of a run also accept skipped tests,
 * repeated ones and none at all. `newestSource` is the time of the last change of the code and of the tests that ran.
 * The rest comes from the files of the project: `leftOut` are test files of the feature that are not in the report,
 * `expectedToFail` files with tests that are marked so, and `invalid` more reasons why the run does not count.
 * "blocked" means that the run does not count, "fail" that it counts and lacks something.
 */
function judgeUnitReport(report, { newestSource, leftOut = [], expectedToFail = [], invalid: others = [] }) {
  if (!isUnitReport(report)) {
    return { verdict: 'blocked', problems: ['This is not a JSON report of Vitest or Jest'], tests: {} };
  }
  const tests = {};
  const listed = [];
  let unlisted = 0;
  const add = (problem) => {
    if (listed.length < MAX_LISTED) listed.push(problem);
    else unlisted += 1;
  };
  for (const file of report.testResults) {
    const outcomes = list(file?.assertionResults).map((test) => {
      const outcome = outcomeOf(test);
      tests[outcome] = (tests[outcome] ?? 0) + 1;
      if (outcome !== 'passed') add(`"${show(test?.fullName) || show(test?.title)}" (${show(file.name)}) ${OUTCOMES[outcome]}`);
      return outcome;
    });
    const problem = findFileProblem(file, outcomes);
    if (problem) add(problem);
  }
  if (unlisted) listed.push(`and ${unlisted} more tests or files that did not pass`);
  for (const file of expectedToFail) listed.push(`${show(file)} has a test that is expected to fail. It shows that something does not work`);

  const invalid = [...findWrongTime(report.startTime, newestSource), ...findWrongSnapshots(report), ...others];
  if (report.wasInterrupted === true) invalid.push('The run was interrupted: run the tests again');
  if (leftOut.length) {
    invalid.push(`Not every test of this feature was run: ${nameFiles(leftOut)} is missing. Run all tests at once, without naming files`);
  }
  const { skipped = 0, todo = 0, ...ran } = tests;
  const hasRun = Object.keys(ran).length > 0;
  // Without any result, a file that could not be loaded is still one.
  const isEmpty = !hasRun && (!listed.length || skipped + todo > 0);
  if (isEmpty) listed.unshift('No test ran');
  if (report.success !== true && !listed.length) listed.push(`${TOOLS[toolOf(report)].name} calls the run failed and names no test. Read what it printed`);
  const problems = [...invalid, ...listed];
  let verdict = problems.length ? 'fail' : 'pass';
  if (invalid.length || isEmpty) verdict = 'blocked';
  return { verdict, problems, tests };
}

/** The text of a test file, or an empty one when it cannot be read or is too large. */
function readTest(file) {
  try {
    return fs.statSync(file).size > MAX_TEST_BYTES ? '' : fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

/** The test files of the report: those in this project, those that are gone, and whether it names others. */
function locateTests(root, report) {
  const base = realPath(path.resolve(root));
  const names = report.testResults.map((file) => file?.name).filter((name) => typeof name === 'string' && path.isAbsolute(name));
  const inside = names.map((name) => toRel(base, realPath(name))).filter((rel) => !path.isAbsolute(rel) && !rel.startsWith('../'));
  const isThere = (rel) => fs.statSync(path.join(root, rel), { throwIfNoEntry: false })?.isFile();
  return { ran: inside.filter(isThere), gone: inside.filter((rel) => !isThere(rel)), isForeign: report.testResults.length > 0 && !inside.length };
}

/** The place and name that a test shares with the file that it is for: src/pay/Form.tsx and src/pay/__tests__/Form.test.tsx. */
const subjectOf = (rel) => rel.replace(/(^|\/)__tests__\//, '$1').replace(TEST_FILE, '$1').replace(/\.[^./]+$/, '');

/**
 * The test files that belong to the feature and were not run: covered by the evidence, named like a covered
 * file beside them, or with the tag of a criterion. Tests for a browser are left to their own check.
 */
function findLeftOut(root, ran, { criteria, sources }) {
  const seen = new Set(ran.map((rel) => pathKey(path.join(root, rel))));
  const covered = new Set(sources);
  const subjects = new Set(sources.map((file) => file.replace(/\.[^./]+$/, '')));
  const tag = criteria.length ? new RegExp(`@(?:${criteria.map(({ id }) => id).join('|')})(?![\\w-])`) : null;
  const leftOut = [];
  for (const rel of findFiles(root, '**')) {
    // Folders such as .claude hold copies of the project.
    if (!(TEST_FILE.test(rel) || IN_TESTS_FOLDER.test(rel)) || /(?:^|\/)\./.test(rel)) continue;
    if (seen.has(pathKey(path.join(root, rel)))) continue;
    const text = readTest(path.join(root, rel));
    const isOurs = covered.has(rel) || subjects.has(subjectOf(rel)) || tag?.test(text);
    if (isOurs && !BROWSER_TEST.test(text)) leftOut.push(rel);
  }
  return leftOut;
}

/**
 * Judges a report file for a feature. `criteria` are its AC nodes and `sources` the files that the evidence
 * covers. A verdict that the caller gives may only be worse than the computed one.
 */
function judgeUnitReportFile(root, rel, { tool, criteria, sources, given }) {
  assertSources(sources);
  const { report, sha256 } = readReport(root, rel, {
    isReport: isUnitReport,
    hint: `is not a JSON report of ${TOOLS[tool].name}, or it is damaged. Write it with: ${TOOLS[tool].run}${quotedPath(rel)}`,
  });
  const other = toolOf(report);
  if (other !== tool) throw refuseReport(rel, `is a report of ${TOOLS[other].name}. Use --tool ${other}`);

  const { ran, gone, isForeign } = locateTests(root, report);
  const invalid = [];
  if (isForeign) invalid.push('The report names no test file of this project: run the tests in this folder');
  if (gone.length) invalid.push(`${nameFiles(gone)} is not there any more: run the tests again`);
  const newest = findNewest(root, [...sources, ...ran]);
  const { verdict: computed, problems, tests } = judgeUnitReport(report, {
    newestSource: newest.time, invalid,
    leftOut: findLeftOut(root, ran, { criteria, sources }),
    expectedToFail: ran.filter((file) => EXPECTED_TO_FAIL.test(readTest(path.join(root, file)))),
  });
  if (report.startTime < newest.time) problems.push(`The file that changed last is ${cleanText(newest.file)}`);
  const verdict = settleVerdict({ given, computed, problems });
  // Neither tool writes the exit code into its report, and Vitest leaves out errors that no test caused.
  const notes = verdict === 'pass'
    ? ['The report shows only the tests. If the run ended with an exit code other than 0, or the type check or the build fails, '
      + 'record it again with --verdict fail']
    : [];
  return { verdict, computed, problems, notes, sha256, details: { computed, tests } };
}

/** The lines that tell how to get a new report after one that is not a pass. */
function describeUnitRerun({ tool, slug, check, report, source }) {
  const globs = source.length ? ` --source ${source.map(quotedPath).join(' ')}` : '';
  return [
    `Next: solve this and run all tests again: ${TOOLS[tool].run}${quotedPath(report)}`,
    `Then: ${uxCommand(`evidence ${slug} ${check} --tool ${tool} --report ${quotedPath(report)}${globs} --by <role>`)}`,
  ].map((line) => cleanText(line, 2000));
}

module.exports = { describeUnitRerun, judgeUnitReport, judgeUnitReportFile };
