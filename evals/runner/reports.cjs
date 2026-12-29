'use strict';

// Reads the reports of Playwright and Vitest. The plugin has readers of its own, with more rules for more kinds of projects. The grades must
// not change with them, so these are small and frozen.

const list = (value) => (Array.isArray(value) ? value : []);
const firstLine = (text) => String(text ?? '').replace(/\u001b\[[\d;]*m/g, '').split('\n').find((line) => line.trim())?.trim().slice(0, 300) ?? '';
/** What Playwright says when the browser is not on this computer. */
const NO_BROWSER = /Executable doesn't exist at|browserType\.launch:/;

function* eachTest({ suites }) {
  for (const suite of list(suites)) {
    for (const spec of list(suite.specs)) for (const test of list(spec.tests)) yield { spec, test };
    yield* eachTest(suite);
  }
}

/** True only for a test that ran and passed at once. Skipped, repeated and "expected to fail" are no pass. */
const isPass = ({ expectedStatus, status, results }) => expectedStatus === 'passed' && status === 'expected' && list(results).length > 0 && results.every((result) => result.status === 'passed');
const errorsOf = ({ results }) => list(results).flatMap(({ errors }) => list(errors).map(({ message }) => firstLine(message)));

/**
 * What a report of Playwright says about the hidden criteria: {status, passed, failed, problems}. A run that says nothing, such as one without a
 * browser or with a hidden file that does not load, is "incomplete": that is our fault, and no failure of the app.
 */
function readHidden(report, ids) {
  const tests = report ? [...eachTest(report)] : [];
  const ran = tests.filter(({ test }) => list(test.results).some(({ status }) => status !== 'skipped' && status !== 'interrupted'));
  const ours = [
    ...list(report?.errors).map(({ message, value }) => `Playwright reports: ${firstLine(message ?? value)}`),
    ...(ran.some(({ test }) => errorsOf(test).some((message) => NO_BROWSER.test(message))) ? ['The browser did not start. Is it installed?'] : []),
    ...(ran.length ? [] : ['No hidden test ran']),
  ];
  if (ours.length) return { status: 'incomplete', passed: [], failed: [], problems: ours };
  const of = (id) => tests.filter(({ spec }) => list(spec.tags).some((tag) => tag.replace(/^@/, '') === id));
  const isMet = (id) => of(id).length > 0 && of(id).every(({ test }) => isPass(test));
  const problems = tests.filter(({ test }) => !isPass(test)).map(({ spec, test }) => `"${spec.title}" did not pass. ${errorsOf(test)[0] ?? ''}`.trim());
  return { status: 'done', passed: ids.filter(isMet), failed: ids.filter((id) => !isMet(id)), problems: problems.slice(0, 30) };
}

/** Whether all unit tests ran and passed, by the report of Vitest and its exit code. */
function readUnit(report, exitCode) {
  const files = list(report?.testResults);
  const tests = files.flatMap(({ assertionResults }) => list(assertionResults));
  const others = tests.filter(({ status }) => status !== 'passed');
  const problems = [
    ...(report ? [] : ['There is no report of the unit tests']),
    ...files.filter(({ status, message }) => status !== 'passed' && message).map(({ message }) => firstLine(message)),
    ...others.map(({ fullName, status, failureMessages }) => `"${fullName}" is ${status}. ${firstLine(list(failureMessages)[0])}`.trim()),
  ];
  return { isPassed: exitCode === 0 && report?.success === true && tests.length > 0 && !others.length, problems: problems.slice(0, 10) };
}

module.exports = { readHidden, readUnit };
