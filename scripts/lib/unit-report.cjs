'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { findFiles, pathKey, quotedPath, realPath, toRel, uxCommand } = require('./paths.cjs');
const { assertSources, findNewest, findWrongTime, list, readReport, refuseReport, settleVerdict, show } = require('./report-file.cjs');
const { cleanText } = require('./text.cjs');

// The verdict of the unit and component tests, computed from the JSON report of Vitest or Jest. Both write
// the same form. It leaves out much: the exit code, the version, the options of the run and the files that were
// not run. The caller gives the exit code. What the files of the project can tell is looked up there.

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

/** Outcomes that count only in a test file of the feature. A failed test counts wherever it is. */
const ONLY_OURS = ['expected-to-fail', 'todo', 'skipped'];

const TEST_FILE = /^(.+)\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const IN_TESTS_FOLDER = /(?:^|\/)__tests__\/(?:.*\/)?[^/]+\.[cm]?[jt]sx?$/;
/** A test for a browser: it names its tool, or its function takes a page after the title: `test('…', async ({ page }) => …)`. */
const BROWSER_TEST = /@playwright\/test|\bcypress\b|,\s*(?:async\s*)?\(\s*\{[^{}()]{0,200}\b(?:page|browser)\b[^{}()]{0,200}\}\s*\)\s*=>/;
/** A test with one of these packages runs in Vitest or Jest, whatever else it looks like. */
const UNIT_TEST = /['"](?:vitest|@jest\/globals|@testing-library\/(?!cypress\b)[\w.-]+)['"]/;
/** `test.fails(…)`, or the options `{ fails: true }` between the title and the function of a test. */
const EXPECTED_TO_FAIL = [
  /\b(?:test|it)(?:\s*\.\s*\w+){0,4}\s*\.\s*(?:fails|failing)\b/,
  /['"`]\s*,\s*\{[^{}]{0,200}\bfails\s*:\s*true\b[^{}]{0,200}\}\s*,\s*(?:async\b|function\b|\(|\w+\s*=>)/,
];
/** A string or a comment. Each also matches without its end, so that no text is searched twice. */
const STRING_OR_COMMENT = /'(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|`(?:\\.|[^`\\])*`?|(\/\/[^\n]*|\/\*(?:[^]*?\*\/|[^]*))/g;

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

const withoutComments = (code) => code.replace(STRING_OR_COMMENT, (text, comment) => (comment ? ' ' : text));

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

/** The start of a run. A report that joins several runs has the time of the joining, and the true times at its files. */
const findStart = ({ startTime, testResults }) =>
  testResults.map((file) => file?.startTime).filter(isTime).reduce((a, b) => Math.min(a, b), startTime);

/** What is wrong with a test file besides its tests: it could not be loaded, a hook threw, the run ended before it, or it is empty. */
function findFileProblem(file, outcomes) {
  if (outcomes.includes('failed')) return null;
  const name = show(file?.name) || 'A test file';
  if (GOOD_FILES.includes(file?.status)) return outcomes.length ? null : `${name} holds no test. Write one, or delete the file`;
  const message = show(file?.message, 300);
  return `${name} ${message ? `failed outside its tests: "${message}"` : 'did not finish'}`;
}

/**
 * Computes the verdict from the single tests and the exit code. Neither is enough alone: a run with skipped or
 * repeated tests, or without any, ends with 0, and an error beside the tests is only seen in the exit code.
 * `newestSource` is the time of the last change of the code and of the tests that ran. The rest comes from the files
 * of the project: `isOurs` tells whether a file of the report belongs to the feature, `leftOut` are test files of the
 * feature that are not in the report, `expectedToFail` its files with tests that are marked so, and `invalid` more
 * reasons why the run does not count. `elsewhere` names the other files with tests that did not run.
 * "blocked" means that the run does not count, "fail" that it counts and lacks something.
 */
function judgeUnitReport(report, { newestSource, exitCode, isOurs = () => true, leftOut = [], expectedToFail = [], invalid: others = [] }) {
  if (!isUnitReport(report)) {
    return { verdict: 'blocked', problems: ['This is not a JSON report of Vitest or Jest'], elsewhere: [], tests: {} };
  }
  const tests = {};
  const elsewhere = new Set();
  const listed = [];
  let isBroken = false;
  let unlisted = 0;
  const add = (problem) => {
    if (listed.length < MAX_LISTED) listed.push(problem);
    else unlisted += 1;
  };
  for (const file of report.testResults) {
    const isOther = !isOurs(file);
    const outcomes = list(file?.assertionResults).map((test) => {
      const outcome = outcomeOf(test);
      tests[outcome] = (tests[outcome] ?? 0) + 1;
      if (isOther && ONLY_OURS.includes(outcome)) elsewhere.add(file.name);
      else if (outcome !== 'passed') add(`"${show(test?.fullName) || show(test?.title)}" (${show(file.name)}) ${OUTCOMES[outcome]}`);
      return outcome;
    });
    const problem = findFileProblem(file, outcomes);
    if (problem) add(problem);
    if (problem && !GOOD_FILES.includes(file?.status)) isBroken = true;
  }
  if (unlisted) listed.push(`and ${unlisted} more tests or files that did not pass`);
  for (const file of expectedToFail) listed.push(`${show(file)} has a test that is expected to fail. It shows that something does not work`);

  const wrongTimes = new Set([...findWrongTime(findStart(report), newestSource), ...findWrongTime(report.startTime, 0)]);
  const invalid = [...wrongTimes, ...findWrongSnapshots(report), ...others];
  if (report.wasInterrupted === true) invalid.push('The run was interrupted: run the tests again');
  if (leftOut.length) {
    invalid.push(`Not every test of this feature was run: ${nameFiles(leftOut)} is missing. Run all tests at once, without naming files`);
  }
  const { skipped = 0, todo = 0, ...ran } = tests;
  const hasRun = Object.keys(ran).length > 0;
  // Without any result, a file that could not be loaded is still one.
  const isEmpty = !hasRun && (!isBroken || skipped + todo > 0);
  if (isEmpty) listed.unshift('No test ran');
  if (exitCode && report.success === true) {
    listed.push(`The run ended with exit code ${exitCode}, and the report does not say why. Something failed beside the tests: `
      + 'read what the run printed');
  }
  if (report.success !== true && !listed.length) listed.push(`${TOOLS[toolOf(report)].name} calls the run failed and names no test. Read what it printed`);
  const problems = [...invalid, ...listed];
  let verdict = problems.length ? 'fail' : 'pass';
  if (invalid.length || isEmpty) verdict = 'blocked';
  if (verdict === 'pass' && exitCode === undefined) {
    problems.push('The exit code of the run is missing, and the report hides some errors: give the number with --exit-code=<n>. '
      + 'If you do not have it, run the tests again');
    verdict = 'blocked';
  }
  return { verdict, problems, elsewhere: [...elsewhere], tests };
}

/** The text of a test file, or an empty one when it cannot be read or is too large. */
function readTest(file) {
  try {
    return fs.statSync(file).size > MAX_TEST_BYTES ? '' : fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

/**
 * The test files of the report: those in this project, those that are gone, whether it names only others, and the
 * path in the project for each name in the report.
 */
function locateTests(root, report) {
  const base = realPath(path.resolve(root));
  const names = report.testResults.map((file) => file?.name).filter((name) => typeof name === 'string' && path.isAbsolute(name));
  const rels = new Map(names.map((name) => [name, toRel(base, realPath(name))])
    .filter(([, rel]) => !path.isAbsolute(rel) && !rel.startsWith('../')));
  const inside = [...new Set(rels.values())];
  const isThere = (rel) => fs.statSync(path.join(root, rel), { throwIfNoEntry: false })?.isFile();
  const isForeign = report.testResults.length > 0 && !inside.length;
  return { ran: inside.filter(isThere), gone: inside.filter((rel) => !isThere(rel)), isForeign, rels };
}

/** The place and name that a test shares with the file that it is for: src/pay/Form.tsx and src/pay/__tests__/Form.test.tsx. */
const subjectOf = (rel) => rel.replace(/(^|\/)__tests__\//, '$1').replace(TEST_FILE, '$1').replace(/\.[^./]+$/, '');

/**
 * Tells by three signs whether a test file belongs to the feature: the evidence covers it, it is named like a covered
 * file beside it, or its text has the tag of a criterion.
 */
function makeBelongs({ criteria, sources }) {
  const covered = new Set(sources);
  const subjects = new Set(sources.map((file) => file.replace(/\.[^./]+$/, '')));
  const tag = criteria.length ? new RegExp(`@(?:${criteria.map(({ id }) => id).join('|')})(?![\\w-])`) : null;
  return (rel, text) => covered.has(rel) || subjects.has(subjectOf(rel)) || Boolean(tag?.test(text));
}

/** The test files that belong to the feature and were not run. Tests for a browser are left to their own check. */
function findLeftOut(root, ran, belongs) {
  const seen = new Set(ran.map((rel) => pathKey(path.join(root, rel))));
  const leftOut = [];
  for (const rel of findFiles(root, '**')) {
    // Folders such as .claude hold copies of the project.
    if (!(TEST_FILE.test(rel) || IN_TESTS_FOLDER.test(rel)) || /(?:^|\/)\./.test(rel)) continue;
    if (seen.has(pathKey(path.join(root, rel)))) continue;
    const text = readTest(path.join(root, rel));
    if (!belongs(rel, text)) continue;
    const code = withoutComments(text);
    if (UNIT_TEST.test(code) || !BROWSER_TEST.test(code)) leftOut.push(rel);
  }
  return leftOut;
}

/** What a computed verdict does not say: tests of others that did not run, and what a pass leaves open. */
function describeLimits({ verdict, others, hasOurs }) {
  const notes = [];
  if (others.length) {
    notes.push(`Tests did not run or are expected to fail in files that do not belong to this feature: ${nameFiles(others)}`);
  }
  if (verdict !== 'pass') return notes;
  if (!hasOurs) {
    notes.push('No test of this feature is in the report: no file has the tag of a criterion, the name of a covered file beside it, '
      + 'or is named by --source');
  }
  return [...notes, 'The report shows only these tests. If the type check, the build or a browser test fails, record it again with --verdict fail'];
}

/**
 * Judges a report file for a feature. `criteria` are its AC nodes and `sources` the files that the evidence
 * covers. `exitCode` is the number with which the run ended, if the caller has it. A verdict that the caller gives
 * may only be worse than the computed one.
 */
function judgeUnitReportFile(root, rel, { tool, criteria, sources, given, exitCode }) {
  assertSources(sources);
  const { report, sha256 } = readReport(root, rel, {
    isReport: isUnitReport,
    hint: `is not a JSON report of ${TOOLS[tool].name}, or it is damaged. Write it with: ${TOOLS[tool].run}${quotedPath(rel)}`,
  });
  const other = toolOf(report);
  if (other !== tool) throw refuseReport(rel, `is a report of ${TOOLS[other].name}. Use --tool ${other}`);

  if (exitCode === 0 && report.success === false) {
    throw refuseReport(rel, 'calls the run failed, which does not fit exit code 0. Take the number directly after the run, in the same call '
      + 'and without a pipe: after "| tail" it is the one of tail');
  }

  const { ran, gone, isForeign, rels } = locateTests(root, report);
  const invalid = [];
  if (isForeign) invalid.push('The report names no test file of this project: run the tests in this folder');
  if (gone.length) invalid.push(`${nameFiles(gone)} is not there any more: run the tests again`);
  const newest = findNewest(root, [...sources, ...ran]);
  const belongs = makeBelongs({ criteria, sources });
  const texts = new Map(ran.map((file) => [file, readTest(path.join(root, file))]));
  // A tag that the code puts together is only in the finished title.
  const titlesOf = (file) => list(file?.assertionResults).map((test) => test?.fullName).filter((title) => typeof title === 'string');
  const ours = new Set(report.testResults.map((file) => [rels.get(file?.name), titlesOf(file)])
    .filter(([file, titles]) => texts.has(file) && belongs(file, [texts.get(file), ...titles].join('\n'))).map(([file]) => file));
  const marked = ran.filter((file) => {
    const code = withoutComments(texts.get(file));
    return EXPECTED_TO_FAIL.some((pattern) => pattern.test(code));
  });
  const { verdict: computed, problems, elsewhere, tests } = judgeUnitReport(report, {
    newestSource: newest.time, exitCode, invalid,
    isOurs: (file) => typeof file?.name !== 'string' || ours.has(rels.get(file.name)),
    leftOut: findLeftOut(root, ran, belongs),
    expectedToFail: marked.filter((file) => ours.has(file)),
  });
  if (findStart(report) < newest.time) problems.push(`The file that changed last is ${cleanText(newest.file)}`);
  const verdict = settleVerdict({ given, computed, problems });
  const others = new Set([...elsewhere.map((name) => rels.get(name) ?? show(name)), ...marked.filter((file) => !ours.has(file))]);
  const notes = describeLimits({ verdict, others: [...others], hasOurs: ours.size > 0 });
  return { verdict, computed, problems, notes, sha256, details: { computed, tests, exitCode } };
}

/** The lines that tell how to get a new report after one that is not a pass. A run that writes none would leave the old one there. */
function describeUnitRerun({ tool, slug, check, report, source }) {
  const globs = source.length ? ` --source ${source.map(quotedPath).join(' ')}` : '';
  const [file, output] = [report, `${report.replace(/\.json$/i, '')}.txt`].map(quotedPath);
  const run = `${TOOLS[tool].run}${file} > ${output} 2>&1`;
  const lines = [
    'Next: solve this and run all tests again. Use one of these lines as it is: after a pipe, or in the next call, the exit code is lost',
    `Bash: rm -f ${file}; ${run}; echo "exit code $?"`,
    `PowerShell: Remove-Item -LiteralPath ${file} -ErrorAction Ignore; ${run}; "exit code $LASTEXITCODE"`,
    `Then, with that number: ${uxCommand(`evidence ${slug} ${check} --tool ${tool} --report ${file}${globs} --exit-code=<n> --by <role>`)}`,
  ];
  return lines.map((line) => cleanText(line, 2000));
}

module.exports = { describeUnitRerun, judgeUnitReport, judgeUnitReportFile };
