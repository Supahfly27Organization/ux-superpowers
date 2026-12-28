'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');
const { resolveProjectFile } = require('./artifacts.cjs');
const { hashBuffer } = require('./hash.cjs');
const { quotedPath, uxCommand } = require('./paths.cjs');
const { refusal } = require('./support.cjs');
const { cleanText } = require('./text.cjs');
const { LOWEST_PLAYWRIGHT, findWebTools, isPlaywrightTooOld } = require('./web-tools.cjs');

// The verdict of a browser check, computed from the JSON report of Playwright. The report comes from the
// project, so every value in it may be missing, of another type or made to mislead.

const MAX_MEGABYTES = 64;
const MAX_LISTED = 20;
const MAX_ERRORS = 5;
/** How far the clock that wrote the report may be ahead of this one. */
const CLOCK_DIFFERENCE_MS = 5 * 60_000;
const RUN_COMMAND = 'npx playwright test --reporter=json --forbid-only --update-snapshots=none';
/** Modes in which a screenshot without a match fails. The others replace the approved picture or add one. */
const STRICT_SNAPSHOTS = ['none', 'default'];
/** Options that leave tests out without a trace in the list of tests. */
const PARTIAL_OPTIONS = ['--last-failed', '--only-changed'];
/** What Playwright says when a browser cannot start because it is not on this computer. */
const NO_BROWSER = /^(Error: )?browserType\.\w+: (Executable doesn't exist at|Chromium distribution '[^']*' is not found)/;
/** Results of a test that did not get to its end. */
const NOT_RUN = ['skipped', 'interrupted'];
/** What is said about a test, by its outcome. */
const OUTCOMES = {
  failed: 'failed',
  flaky: 'passed only when it was repeated',
  'expected-to-fail': 'is marked with test.fail(), so it shows that something does not work',
  skipped: 'was skipped or never started',
};
/** The outcomes of a test that ran and does not prove anything. */
const FAILING = ['failed', 'flaky', 'expected-to-fail'];
const RANKS = { fail: 0, blocked: 1, 'not-verified': 1, pass: 2 };

const list = (value) => (Array.isArray(value) ? value : []);
/** Text of the report for one line. It is cut first, because cleaning a very long text is slow. */
const show = (value, limit = 200) =>
  cleanText(stripVTControlCharacters(typeof value === 'string' ? value.slice(0, 4 * limit) : ''), limit);

const startOf = (report) => Date.parse(typeof report?.stats?.startTime === 'string' ? report.stats.startTime : '');
const isStale = (report, newestSource) => startOf(report) < newestSource;
const isPlaywrightReport = (report) => Array.isArray(report?.suites) && Array.isArray(report.errors)
  && typeof report.config === 'object' && !Number.isNaN(startOf(report));

/** The version of Playwright that wrote the report, or null. */
function versionOf({ config }) {
  const version = config?.version;
  return typeof version === 'string' && /^\d+\.\d+\.[\w.+-]{1,40}$/.test(version) ? version : null;
}

/** Every test of the report with the spec it belongs to. A spec has one test for each project. */
function* eachTest(report) {
  const suites = [...report.suites];
  // The list grows while it is read. Calling itself would overflow on a report that is nested deeply.
  for (const suite of suites) {
    for (const inner of list(suite?.suites)) suites.push(inner);
    for (const spec of list(suite?.specs)) for (const test of list(spec?.tests)) yield { spec, test };
  }
}

/** "passed", "no-browser" or a key of OUTCOMES. Only a test whose every result is a pass has passed. */
function outcomeOf(test) {
  const results = list(test?.results);
  const ran = results.filter((result) => typeof result?.status === 'string' && !NOT_RUN.includes(result.status));
  if (!ran.length) return 'skipped';
  const hasNoBrowser = ({ errors }) => list(errors).some((error) => NO_BROWSER.test(show(error?.message)));
  if (ran.every(hasNoBrowser)) return 'no-browser';
  if (test.expectedStatus === 'failed') return 'expected-to-fail';
  if (test.status === 'flaky') return 'flaky';
  const isPassed = test.expectedStatus === 'passed' && test.status === 'expected'
    && results.every((result) => result?.status === 'passed');
  return isPassed ? 'passed' : 'failed';
}

/** The IDs that a test is tagged with. Reports leave out the "@" of a tag. */
const tagsOf = (spec) => new Set(list(spec.tags).map((tag) => String(typeof tag === 'string' ? tag : '').replace(/^@/, '')));

function describeTest({ spec, test }, outcome) {
  const place = [`${show(spec.file)}:${Number(spec.line) || '?'}`, show(test?.projectName, 60)].filter(Boolean).join(', ');
  return `"${show(spec.title)}" (${place}) ${OUTCOMES[outcome]}`;
}

/** Whether the tests of a criterion prove it, and the sentence about it if they do not. */
function judgeCriterion(id, outcomes) {
  const lacks = (status, why) => ({ status, problem: `${id} is not proven: ${why}` });
  if (!outcomes.size) {
    return lacks('missing', `no test in the report has its tag. Write { tag: '@${id}' } at the test that proves it`);
  }
  if (FAILING.some((outcome) => outcomes.has(outcome))) {
    return lacks('failed', 'a test with its tag did not pass');
  }
  if (outcomes.size > 1 || !outcomes.has('passed')) return lacks('missing', 'a test with its tag did not run');
  return { status: 'passed' };
}

/** What was wrong with the settings of the run, so that its tests could pass without showing anything. */
function findWrongSettings({ config }) {
  const [projects, filtered] = [list(config.projects), list(config.filteredProjects)];
  if (!projects.length || !filtered.length) {
    return ['The report does not say how the tests were run. A report of merge-reports leaves that out, and so does Playwright '
      + 'below 1.64. Run all tests at once with a current version'];
  }
  const wrong = [];
  if (filtered.some((project) => project?.ignoreSnapshots !== false)) {
    wrong.push('Visual checks were switched off: run without --ignore-snapshots, and without ignoreSnapshots in the configuration');
  }
  if (!STRICT_SNAPSHOTS.includes(config.updateSnapshots)) {
    wrong.push(`Pictures to compare with could be replaced during the run, by the mode "${show(config.updateSnapshots)}": `
      + 'run with --update-snapshots=none');
  }
  if (config.shard) wrong.push('Only a part of the tests was run: leave out --shard');
  for (const option of PARTIAL_OPTIONS) {
    const isUsed = list(config.argv).some((argument) => typeof argument === 'string' && argument.split('=', 1)[0] === option);
    if (isUsed) wrong.push(`Only a part of the tests was run: leave out ${option}`);
  }
  const ran = new Set(filtered.map((project) => project?.name));
  const left = projects.filter((project) => typeof project?.name !== 'string' || !ran.has(project.name));
  if (left.length) {
    const names = left.slice(0, MAX_ERRORS).map((project) => `"${show(project?.name, 60)}"`).join(', ');
    const more = left.length > MAX_ERRORS ? ` and ${left.length - MAX_ERRORS} more` : '';
    wrong.push(`Not every project of the configuration was run: ${names}${more} is missing. Leave out --project`);
  }
  if (config.forbidOnly !== true) wrong.push(`A test.only could hide other tests. Run: ${RUN_COMMAND}`);
  return wrong;
}

/** Why the run does not count at all, whatever its tests say. */
function findInvalid(report, newestSource) {
  const invalid = [];
  const date = (time) => new Date(time).toISOString();
  const start = startOf(report);
  if (isStale(report, newestSource)) {
    invalid.push(`The report is from ${date(start)}, before the last change at ${date(newestSource)}: run the tests again`);
  }
  if (start > Date.now() + CLOCK_DIFFERENCE_MS) {
    invalid.push(`The report is from ${date(start)}, which is in the future: check the clock and run the tests again`);
  }
  const version = versionOf(report);
  if (version && !isPlaywrightTooOld(version)) return [...invalid, ...findWrongSettings(report)];
  return [...invalid, `The report is from ${version ? `Playwright ${version}` : 'an unknown version of Playwright'}: `
    + `use ${LOWEST_PLAYWRIGHT} or later`];
}

/** What kept a run that counts from being complete. */
function findInterruptions({ errors }, counts, total) {
  const found = errors.slice(0, MAX_ERRORS).map((error) =>
    // Code can throw something other than an error; Playwright then writes it as a value.
    `Playwright reported a problem with the run: "${show(error?.message) || show(error?.value) || 'a problem without a message'}"`);
  if (errors.length > MAX_ERRORS) found.push(`and ${errors.length - MAX_ERRORS} more problems with the run`);
  const missing = counts.get('no-browser');
  if (missing) {
    found.push(`Not run, blocked: the browser is not installed for ${missing} test${missing > 1 ? 's' : ''}. `
      + 'A person has to approve the download: npx playwright install');
  } else if ((counts.get('skipped') ?? 0) === total) found.push('No test ran');
  return found;
}

/**
 * Computes the verdict from the single tests; the totals and the exit code of a run also accept skipped
 * and flaky tests. `required` are the IDs of the criteria, `newestSource` is the time of the last change
 * of what it has to prove. "blocked" means that the run does not count, "fail" that it counts and lacks something.
 * A test is "missing" for a criterion when none has its tag or one with its tag did not run.
 */
function judgeReport(report, { required, newestSource }) {
  if (!isPlaywrightReport(report)) {
    return {
      verdict: 'blocked',
      problems: ['This is not a JSON report of Playwright'],
      tests: Object.fromEntries(required.map((id) => [id, 'missing'])),
    };
  }
  const found = new Map(required.map((id) => [id, new Set()]));
  const counts = new Map();
  let total = 0;
  const listed = [];
  let unlisted = 0;
  for (const entry of eachTest(report)) {
    const outcome = outcomeOf(entry.test);
    total += 1;
    counts.set(outcome, (counts.get(outcome) ?? 0) + 1);
    for (const tag of tagsOf(entry.spec)) found.get(tag)?.add(outcome);
    if (!Object.hasOwn(OUTCOMES, outcome)) continue;
    if (listed.length < MAX_LISTED) listed.push(describeTest(entry, outcome));
    else unlisted += 1;
  }
  if (unlisted) listed.push(`and ${unlisted} more tests that did not pass`);

  const invalid = findInvalid(report, newestSource);
  const interruptions = findInterruptions(report, counts, total);
  const criteria = required.map((id) => ({ id, ...judgeCriterion(id, found.get(id)) }));
  const problems = [...invalid, ...interruptions, ...criteria.flatMap(({ problem }) => problem ?? []), ...listed];
  const hasFailure = FAILING.some((outcome) => counts.has(outcome));
  let verdict = problems.length ? 'fail' : 'pass';
  // A test that failed is a result, also in a run that stopped early.
  if (invalid.length || (interruptions.length && !hasFailure)) verdict = 'blocked';
  return { verdict, problems, tests: Object.fromEntries(criteria.map(({ id, status }) => [id, status])) };
}

/** A report inside the project with the hash of exactly the content that was read. */
function readReport(root, rel) {
  const refuse = (why) => refusal(`No evidence was recorded: the report ${rel} ${why}`);
  const file = resolveProjectFile(root, rel);
  let buffer;
  try {
    const stat = fs.statSync(file);
    if (stat.size > MAX_MEGABYTES * 1024 * 1024) {
      throw refuse(`is larger than ${MAX_MEGABYTES} MB. Run only the tests of this feature`);
    }
    buffer = stat.isFile() ? fs.readFileSync(file) : null; // Reading a pipe would wait forever.
  } catch (error) {
    if (error.exitCode) throw error;
  }
  if (!buffer) throw refuse('cannot be read in this project');
  let report;
  try {
    report = JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    // Handled below, like JSON of another kind.
  }
  if (!isPlaywrightReport(report)) {
    throw refuse('is not a JSON report of Playwright, or it is damaged. Write it with --reporter=json and PLAYWRIGHT_JSON_OUTPUT_FILE');
  }
  return { report, sha256: hashBuffer(buffer) };
}

/**
 * Judges a report file for a feature. `criteria` are its AC nodes and `sources` the files that the evidence
 * covers. A verdict that the caller gives may only be worse than the computed one: a reviewer can see more
 * than the tests do.
 */
function judgeReportFile(root, rel, { criteria, sources, given }) {
  if (!sources.length) {
    throw refusal('No evidence was recorded: without a source file nobody can tell whether the report is about the current code. '
      + 'Name the code with --source <glob>');
  }
  const { report, sha256 } = readReport(root, rel);
  // A criterion that was changed after the run is not proven by it either.
  const files = [...new Set([...sources, ...criteria.map(({ file }) => file)])];
  const newest = files.map((file) => ({ file, time: fs.statSync(path.join(root, file)).mtimeMs }))
    .reduce((a, b) => (b.time > a.time ? b : a));
  const { verdict: computed, problems, tests } = judgeReport(report, {
    required: criteria.map(({ id }) => id), newestSource: newest.time,
  });
  // A pattern in --source may also match files that the run itself writes.
  if (isStale(report, newest.time)) problems.push(`The file that changed last is ${cleanText(newest.file)}`);
  if (RANKS[given] > RANKS[computed]) {
    throw refusal(`No evidence was recorded: --verdict "${given}" is better than what the report shows, which is "${computed}". `
      + `Leave out --verdict to record that. ${problems.join('; ')}`);
  }
  const verdict = RANKS[given] < RANKS[computed] ? given : computed;
  return { verdict, computed, problems, sha256, details: { toolVersion: versionOf(report), computed, tests } };
}

/** The lines that tell how to get a new report after one that is not a pass. */
function describeRerun(root, { slug, check, report, source }) {
  const { status, version, install } = findWebTools(root).playwright;
  const why = status === 'version-too-old'
    ? `Playwright ${version} is older than ${LOWEST_PLAYWRIGHT}`
    : 'Playwright was not found in the package.json files and node_modules of this project';
  const globs = source.length ? ` --source ${source.map(quotedPath).join(' ')}` : '';
  return [
    ...(status === 'available' ? [] : [`${why}. A person has to approve this command: ${install}`]),
    `Next: solve this and run the tests again, with PLAYWRIGHT_JSON_OUTPUT_FILE set to ${quotedPath(report)}: ${RUN_COMMAND}`,
    `Then: ${uxCommand(`evidence ${slug} ${check} --tool playwright --report ${quotedPath(report)}${globs} --by <role>:<agent-id>`)}`,
  ].map((line) => cleanText(line, 2000));
}

module.exports = { describeRerun, judgeReport, judgeReportFile };
