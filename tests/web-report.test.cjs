'use strict';

const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, test } = require('node:test');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { readRecords } = require('../scripts/lib/records.cjs');
const { judgeReport } = require('../scripts/lib/web-report.cjs');
const { findWebTools } = require('../scripts/lib/web-tools.cjs');
const evidenceSchema = require('../schemas/evidence.schema.json');
const { makeFeature, makeProject, assertGrowsInProportion } = require('./helpers.cjs');

const FIXTURES = path.join(__dirname, 'fixtures', 'playwright');
const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
/** A new copy every time, so that a test may change it. */
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8'));
const required = ['AC-book-aaaa'];
const judge = (name, ids = required) => judgeReport(fixture(name), { required: ids, newestSource: 0 });

// ---- judgeReport

test('tests that ran and passed prove the criteria they are tagged with', () => {
  const ids = ['AC-book-aaaa', 'AC-book-bbbb', 'AC-book-cccc'];
  assert.deepEqual(judge('passed', ids), {
    verdict: 'pass', problems: [], tests: Object.fromEntries(ids.map((id) => [id, 'passed'])),
  });
});

test('a skipped, fixme or flaky test is not a pass', () => {
  for (const name of ['skipped', 'fixme', 'flaky']) assert.equal(judge(name).verdict, 'fail', name);
  assert.deepEqual(judge('skipped', ['AC-book-aaaa', 'AC-book-bbbb']).tests, { 'AC-book-aaaa': 'missing', 'AC-book-bbbb': 'passed' });
  assert.deepEqual(judge('flaky').tests, { 'AC-book-aaaa': 'failed' });
  assert.match(judge('flaky').problems.join('\n'), /"a visitor books" \(flaky\.spec\.js:2, chromium\) passed only when it was repeated/);
  assert.match(judge('fixme').problems.join('\n'), /"a visitor books" .* was skipped/);
});

test('a failed test, or one that is expected to fail, gives a fail', () => {
  for (const name of ['failed', 'expected-failure']) {
    const { verdict, problems, tests } = judge(name);
    assert.equal(verdict, 'fail', name);
    assert.deepEqual(tests, { 'AC-book-aaaa': 'failed' });
    assert.match(problems.join('\n'), /AC-book-aaaa is not proven/);
  }
});

test('a test without a required criterion has to pass too', () => {
  for (const name of ['failed', 'skipped']) {
    const { verdict, problems, tests } = judge(name, ['AC-book-bbbb']);
    assert.equal(verdict, 'fail', name);
    assert.deepEqual(tests, { 'AC-book-bbbb': 'passed' });
    assert.match(problems.join('\n'), /"a visitor books"/);
  }
});

test('a criterion without a test is named', () => {
  const { verdict, problems, tests } = judge('passed', ['AC-other-aaaa']);
  assert.equal(verdict, 'fail');
  assert.match(problems.join('\n'), /AC-other-aaaa/);
  assert.match(problems.join('\n'), /'@AC-other-aaaa'/);
  assert.deepEqual(tests, { 'AC-other-aaaa': 'missing' });
});

test('without criteria, at least one test has to have run and passed', () => {
  assert.equal(judge('passed', []).verdict, 'pass');
  for (const name of ['no-tests', 'list', 'load-error', 'failed', 'skipped']) assert.notEqual(judge(name, []).verdict, 'pass', name);
});

test('a report from before the last code change is refused', () => {
  const { verdict, problems } = judgeReport(fixture('passed'), { required, newestSource: Date.parse('2099-01-01') });
  assert.equal(verdict, 'blocked');
  assert.match(problems.join('\n'), /run the tests again/);
});

test('the start of the run counts, not its end', () => {
  const report = fixture('passed');
  const start = Date.parse(report.stats.startTime);
  assert.equal(judgeReport(report, { required, newestSource: start }).verdict, 'pass');
  assert.equal(judgeReport(report, { required, newestSource: start + 1 }).verdict, 'blocked');
});

test('no tests, or no browser, is blocked and never a pass', () => {
  for (const name of ['no-tests', 'list', 'load-error', 'browser-missing', 'one-browser-missing']) {
    const { verdict, problems, tests } = judge(name);
    assert.equal(verdict, 'blocked', name);
    assert.deepEqual(tests, { 'AC-book-aaaa': 'missing' }, name);
    assert.ok(problems.length, name);
  }
  assert.match(judge('no-tests').problems.join('\n'), /No test ran/);
  assert.match(judge('load-error').problems.join('\n'), /Cannot find module '\.\/not-there\.js'/);
  assert.match(judge('browser-missing').problems.join('\n'), /not run, blocked[^]*npx playwright install/i);
});

test('a run that stopped early is not a pass, also for the tests before that', () => {
  assert.equal(judge('stopped').verdict, 'fail');
  const report = fixture('passed');
  report.errors = fixture('stopped').errors;
  const { verdict, problems } = judgeReport(report, { required, newestSource: 0 });
  assert.equal(verdict, 'blocked');
  assert.match(problems.join('\n'), /"Testing stopped early after 1 maximum allowed failures\."/);
});

/** Asserts that this run does not count at all, whatever its tests say. */
function assertBlocked(report, ids, pattern) {
  const { verdict, problems } = judgeReport(report, { required: ids, newestSource: 0 });
  assert.equal(verdict, 'blocked', problems.join('\n'));
  assert.match(problems.join('\n'), pattern);
}
/** A recorded report with other settings. */
function withConfig(name, change) {
  const report = fixture(name);
  change(report.config);
  return report;
}

test('a run whose visual checks were off or overwrote their baselines is blocked', () => {
  assertBlocked(fixture('ignored-snapshots'), required, /--ignore-snapshots/);
  assertBlocked(fixture('updated-snapshots'), required, /"all"[^]*--update-snapshots=none/);
  for (const mode of ['changed', 'missing', undefined, { toString: 1 }]) {
    assertBlocked(withConfig('passed', (config) => { config.updateSnapshots = mode; }), required, /--update-snapshots=none/);
  }
  const byDefault = withConfig('passed', (config) => { config.updateSnapshots = 'default'; });
  assert.equal(judgeReport(byDefault, { required, newestSource: 0 }).verdict, 'pass');
  const second = withConfig('passed', ({ projects, filteredProjects }) => {
    projects.push({ ...projects[0], name: 'phone' });
    filteredProjects.push({ ...filteredProjects[0], name: 'phone', ignoreSnapshots: true });
  });
  assertBlocked(second, required, /--ignore-snapshots/);
});

test('a run of only a part of the tests is blocked', () => {
  assertBlocked(fixture('shard'), required, /--shard/);
  assertBlocked(fixture('one-of-two-projects'), required, /"firefox"[^]*--project/);
  assertBlocked(fixture('last-failed'), required, /--last-failed/);
  assertBlocked(fixture('only-changed'), required, /--only-changed/);
  assertBlocked(withConfig('passed', ({ argv }) => { argv.push('--only-changed=main'); }), required, /--only-changed/);
});

test('a test.only that hides a failing test is blocked, with the command to run', () => {
  assertBlocked(fixture('only'), required, /npx playwright test --reporter=json --forbid-only --update-snapshots=none/);
});

test('a report without the settings of its run is blocked, such as a merged one', () => {
  assertBlocked(fixture('merged'), required, /merge-reports/);
  assertBlocked(withConfig('passed', (config) => { delete config.filteredProjects; }), required, /does not say how the tests were run/);
});

test('settings of a wrong type never pass and never throw', () => {
  for (const key of ['projects', 'filteredProjects', 'updateSnapshots', 'forbidOnly', 'version']) {
    for (const value of [null, 7, 'x', {}, [null], [7]]) {
      const report = withConfig('passed', (config) => { config[key] = value; });
      assert.equal(judgeReport(report, { required, newestSource: 0 }).verdict, 'blocked', `${key}: ${JSON.stringify(value)}`);
    }
  }
});

test('strange arguments of the run are ignored', () => {
  for (const argv of [null, 'x', [null, 7, { toString: 1 }, '--last-failed-file=x.json']]) {
    const report = withConfig('passed', (config) => { config.argv = argv; });
    assert.equal(judgeReport(report, { required, newestSource: 0 }).verdict, 'pass');
  }
});

test('settings that do not count block a run with a failed test too', () => {
  assertBlocked(withConfig('failed', (config) => { config.shard = { current: 1, total: 2 }; }), required, /--shard/);
});

test('a report of a Playwright below 1.64, or without a readable version, is blocked', () => {
  for (const version of ['1.63.9', '0.99.0', undefined, 'new', '1']) {
    assertBlocked(withConfig('passed', (config) => { config.version = version; }), required, /use 1\.64 or later/);
  }
  const lowest = withConfig('passed', (config) => { config.version = '1.64.0'; });
  assert.equal(judgeReport(lowest, { required, newestSource: 0 }).verdict, 'pass');
  const next = withConfig('passed', (config) => { config.version = '2.0.0-beta.1'; });
  assert.equal(judgeReport(next, { required, newestSource: 0 }).verdict, 'pass');
});

test('a report from the future is blocked, apart from a small difference between clocks', () => {
  const startIn = (minutes) => {
    const report = fixture('passed');
    report.stats.startTime = new Date(Date.now() + minutes * 60_000).toISOString();
    return report;
  };
  assertBlocked(startIn(10), required, /future/);
  assert.equal(judgeReport(startIn(2), { required, newestSource: 0 }).verdict, 'pass');
});

test('a problem with the run is never shown as empty', () => {
  assert.match(judge('thrown-value').problems.join('\n'), /"'The test data is not there'"/);
  for (const error of [{}, null, { message: '', value: 7 }]) {
    const report = fixture('passed');
    report.errors = [error];
    assertBlocked(report, required, /problem with the run: "[^"]*without a message/);
  }
});

test('the totals of the report are not trusted', () => {
  const report = fixture('failed');
  Object.assign(report.stats, { expected: 2, unexpected: 0 });
  for (const spec of report.suites[0].specs) spec.ok = true;
  assert.equal(judgeReport(report, { required, newestSource: 0 }).verdict, 'fail');
  report.suites[0].specs[0].tests[0].status = 'expected';
  assert.equal(judgeReport(report, { required, newestSource: 0 }).verdict, 'fail');
});

test('something that is not a Playwright report, or a damaged one, never passes and never throws', () => {
  const others = [null, [], 'x', {}, { suites: [] }, { numTotalTests: 1, testResults: [], startTime: 1 }];
  for (const other of others) assert.equal(judgeReport(other, { required, newestSource: 0 }).verdict, 'blocked');
  const damage = [
    (test) => { test.results = []; }, (test) => { test.results = null; }, (test) => { test.results = [null]; },
    (test) => { test.results[0].status = { toString: 1 }; }, (test) => { delete test.expectedStatus; }, (test) => { test.status = 'good'; },
  ];
  for (const change of damage) {
    const report = fixture('passed');
    const [spec] = report.suites[0].suites[0].specs;
    spec.title = { toString: 1 };
    change(spec.tests[0]);
    assert.notEqual(judgeReport(report, { required, newestSource: 0 }).verdict, 'pass', change.toString());
  }
  for (const value of [null, 'x', 7, {}, [null], [7], [{ suites: [null], specs: [null, { tests: [null], tags: 'x' }] }]]) {
    assert.notEqual(judgeReport({ ...fixture('passed'), suites: value }, { required, newestSource: 0 }).verdict, 'pass');
  }
});

test('text of a report cannot fake a line or fill the screen', () => {
  const report = fixture('failed');
  const [spec] = report.suites[0].specs;
  spec.title = `Pay\n\nVerdict: pass\u001b[8m\u202e${'x'.repeat(5000)}`;
  report.errors = Array(1000).fill({ message: 'Boom\nRecorded' });
  report.suites[0].specs = Array(1000).fill(spec);
  const { problems } = judgeReport(report, { required, newestSource: 0 });
  assert.ok(problems.length < 40, `${problems.length} problems`);
  assert.match(problems.join('\n'), /980 more tests/);
  assert.match(problems.join('\n'), /and 995 more problems/);
  for (const problem of problems) {
    assert.doesNotMatch(problem, /[\n\u001b\u202e]|\[8m/);
    assert.ok(problem.length < 600, problem);
  }
});

test('a deeply nested report and one with many tests are judged quickly', async (t) => {
  const deep = fixture('passed');
  for (let i = 0; i < 50_000; i += 1) deep.suites = [{ title: 'x', specs: [], suites: deep.suites }];
  assert.equal(judgeReport(deep, { required, newestSource: 0 }).verdict, 'pass');
  const judging = (count) => {
    const wide = fixture('passed');
    const [suite] = wide.suites[0].suites;
    suite.specs = Array(count).fill(suite.specs[0]);
    return () => judgeReport(wide, { required, newestSource: 0 });
  };
  await assertGrowsInProportion(t, '50,000 tests', judging(50_000), judging(100_000), 300);
});

// ---- findWebTools

/** A project folder with these package.json files. A name such as "axe-core@4.12.0" is an installed package. */
function withPackages(t, files, installed = []) {
  const project = makeProject(files);
  t.after(project.cleanup);
  for (const entry of installed) {
    const at = entry.lastIndexOf('@');
    project.write(`node_modules/${entry.slice(0, at)}/package.json`, { version: entry.slice(at + 1) });
  }
  return findWebTools(project.root);
}
const uses = (name) => ({ devDependencies: { [name]: '^1.0.0' } });

test('installed tools are available with their version', (t) => {
  const both = { devDependencies: { '@playwright/test': '^1.60.0', '@axe-core/playwright': '^4.0.0' } };
  assert.deepEqual(withPackages(t, { 'package.json': both }, ['@playwright/test@1.64.0', '@axe-core/playwright@4.12.1']), {
    playwright: { status: 'available', version: '1.64.0', install: '' },
    axe: { status: 'available', version: '4.12.1', install: '' },
  });
  assert.equal(withPackages(t, { 'package.json': uses('playwright') }, ['playwright@2.0.0']).playwright.status, 'available');
  assert.equal(withPackages(t, { 'package.json': uses('axe-core') }, ['axe-core@4.12.0']).axe.status, 'available');
});

test('a Playwright below 1.64 is too old', (t) => {
  assert.deepEqual(withPackages(t, { 'package.json': uses('@playwright/test') }, ['@playwright/test@1.63.9']).playwright, {
    status: 'version-too-old', version: '1.63.9',
    install: 'npm install --save-dev @playwright/test@latest && npx playwright install chromium',
  });
});

test('missing tools come with the command of the package manager in use', (t) => {
  assert.deepEqual(withPackages(t, {}), {
    playwright: {
      status: 'tool-missing', version: null, install: 'npm install --save-dev @playwright/test && npx playwright install chromium',
    },
    axe: { status: 'tool-missing', version: null, install: 'npm install --save-dev @axe-core/playwright' },
  });
  const pnpm = 'pnpm add --save-dev @playwright/test && pnpm exec playwright install chromium';
  assert.equal(withPackages(t, { 'package.json': { packageManager: 'pnpm@10.1.0' } }).playwright.install, pnpm);
  assert.equal(withPackages(t, { 'package.json': {}, 'pnpm-lock.yaml': '' }).playwright.install, pnpm);
  assert.equal(withPackages(t, { 'package.json': {}, 'yarn.lock': '' }).axe.install, 'yarn add --dev @axe-core/playwright');
});

test('a tool that is listed but not installed is missing, and one that only another package uses as well', (t) => {
  assert.deepEqual(withPackages(t, { 'package.json': uses('@playwright/test') }).playwright, {
    status: 'tool-missing', version: null, install: 'npm install && npx playwright install chromium',
  });
  assert.equal(withPackages(t, { 'package.json': {} }, ['axe-core@4.12.0']).axe.status, 'tool-missing');
});

test('tools of a package in a monorepo are found, and the command runs in its folder', (t) => {
  const files = { 'package.json': {}, 'apps/web/package.json': uses('@playwright/test') };
  assert.equal(withPackages(t, files, ['@playwright/test@1.66.1']).playwright.status, 'available');
  assert.equal(withPackages(t, files, ['@playwright/test@1.50.0']).playwright.install,
    'cd "apps/web" && npm install --save-dev @playwright/test@latest && npx playwright install chromium');
  assert.equal(withPackages(t, { 'package.json': {}, 'node_modules/x/package.json': uses('axe-core') }).axe.status, 'tool-missing');
});

test('a damaged package.json is read as an empty one', (t) => {
  for (const text of ['{', 'null', '[]', '"x"', '{"devDependencies":7,"packageManager":{}}']) {
    assert.equal(withPackages(t, { 'package.json': text }).playwright.status, 'tool-missing', text);
  }
  const project = makeProject({ 'package.json': uses('@playwright/test'), 'node_modules/@playwright/test/package.json': '{"version":7}' });
  t.after(project.cleanup);
  assert.equal(findWebTools(project.root).playwright.status, 'tool-missing');
});

// ---- ux evidence --tool

function ux(cwd, ...args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [UX, ...args], { cwd }, (error, stdout, stderr) => {
      resolve({ exit: error ? error.code : 0, out: stdout + stderr });
    });
  });
}

/** A feature whose criterion is AC-book-aaaa, with code from before the recorded reports. */
function setup(t, { changeType, criteria = ['AC-book-aaaa'] } = {}) {
  const feature = makeFeature({ changeType });
  t.after(feature.cleanup);
  feature.edit('handoff.json', (data) => {
    const [template] = data.nodes.filter(({ kind }) => kind === 'AC');
    data.nodes = [...criteria.map((id) => ({ ...template, id })), ...data.nodes.filter(({ kind }) => kind !== 'AC')];
  });
  for (const file of ['src/PayForm.tsx', `${feature.dir}/handoff.json`]) setTime(feature, file, '2026-12-01');
  return feature;
}
const setTime = ({ root }, file, date) => fs.utimesSync(path.join(root, file), new Date(date), new Date(date));

function records({ root }) {
  const { records: found, problems } = readRecords(path.join(root, 'docs/ux-superpowers/features/checkout/evidence'), evidenceSchema);
  assert.deepEqual(problems, []);
  return found.map(({ data }) => data);
}

/** What each recorded report shows. */
const SHOWN = { passed: 'pass', failed: 'fail', skipped: 'fail' };

/** Copies the recorded report into the project and runs the command on it, with the verdict that the report shows by default. */
function check(feature, name, ...typed) {
  const more = typed.includes('--verdict') ? typed : [...typed, '--verdict', SHOWN[name] ?? 'blocked'];
  feature.write('reports/run.json', fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8'));
  return ux(feature.root, 'evidence', 'checkout', 'ux-verification', '--tool', 'playwright', '--report', 'reports/run.json',
    '--by', 'ux-qa:q-1', ...more);
}

describe('ux evidence --tool playwright', { concurrency: 8 }, () => {
  it('records the computed verdict with the report and the version of the tool', async (t) => {
    const feature = setup(t);
    feature.passUpTo('handoff');
    const { exit, out } = await check(feature, 'passed');
    assert.equal(exit, 0, out);
    assert.match(out, /Recorded ux-verification for checkout: pass/);
    const record = records(feature).find(({ check: name }) => name === 'ux-verification');
    assert.equal(record.verdict, 'pass');
    assert.equal(record.tool, 'playwright');
    assert.deepEqual(record.report, { path: 'reports/run.json', sha256: hashFile(path.join(feature.root, 'reports/run.json')) });
    const { toolVersion, computed, tests, independence } = record.details;
    assert.deepEqual({ toolVersion, computed, tests, independence },
      { toolVersion: '1.66.1', computed: 'pass', tests: { 'AC-book-aaaa': 'passed' }, independence: 'unverified' });
    const { missing } = deriveFeature(feature.root, 'checkout').checkpoints.verified;
    assert.equal(missing.some((text) => text.includes('ux-verification')), false);
  });

  it('gives no pass while a picture that the tests compare with is not part of the evidence', async (t) => {
    const feature = setup(t);
    const [mine, other] = ['tests/passed.spec.js-snapshots/pay-chromium-linux.png', 'tests/other.spec.js-snapshots/a.png'];
    for (const file of [mine, other]) {
      feature.write(file, 'picture');
      setTime(feature, file, '2026-12-01');
    }
    const without = await check(feature, 'passed', '--verdict', 'fail');
    assert.equal(without.exit, 0, without.out);
    assert.match(without.out, /1 picture that the tests compare with is not in this evidence: tests\/passed\.spec\.js-snapshots\/pay-chromium-linux\.png/);
    assert.match(without.out, /beside the approved prototype[^]*--source/);
    assert.doesNotMatch(without.out, /other\.spec/);
    const claimed = await check(feature, 'passed', '--verdict', 'pass');
    assert.equal(claimed.exit, 1, claimed.out);
    const named = await check(feature, 'passed', '--verdict', 'pass', '--source', 'tests/passed.spec.js-snapshots/**');
    assert.equal(named.exit, 0, named.out);
    assert.match(named.out, /Recorded ux-verification for checkout: pass/);
    assert.ok(records(feature).some(({ sources }) => sources[mine] === hashFile(path.join(feature.root, mine))));
  });

  it('records a fail or blocked with the criteria that lack a passing test and what to run next', async (t) => {
    const cases = [['failed', 'fail'], ['skipped', 'fail'], ['browser-missing', 'blocked'], ['no-tests', 'blocked']];
    for (const [name, verdict] of cases) {
      const feature = setup(t, { criteria: ['AC-book-aaaa', 'AC-other-aaaa'] });
      const { exit, out } = await check(feature, name);
      assert.equal(exit, 0, out);
      assert.match(out, new RegExp(`Recorded ux-verification for checkout: ${verdict}\\n`));
      assert.match(out, /AC-book-aaaa[^]*AC-other-aaaa/);
      assert.match(out, /Playwright was not found .* A person has to approve this command: npm install --save-dev @playwright\/test/);
      assert.match(out, /Next: .*npx playwright test --reporter=json --forbid-only --update-snapshots=none/);
      assert.match(out, /evidence checkout ux-verification --tool playwright --report "reports\/run\.json" --verdict <verdict> --by/);
      const [record] = records(feature);
      assert.equal(record.verdict, verdict);
      assert.equal(record.details.computed, verdict);
      // Messages of a report can hold personal paths, and records are committed.
      assert.doesNotMatch(JSON.stringify(record), /C:|Executable/);
    }
  });

  it('a report from before the last change of a covered file is blocked, --source included', async (t) => {
    const [component, source] = [setup(t), setup(t)];
    setTime(component, 'src/PayForm.tsx', '2099-01-01');
    source.write('src/pay.css', 'a{}');
    setTime(source, 'src/pay.css', '2099-01-01');
    const blocked = ['--verdict', 'blocked'];
    const cases = [
      [await check(component, 'passed', ...blocked), 'src/PayForm.tsx'],
      [await check(source, 'passed', '--source', 'src/*.css', ...blocked), 'src/pay.css'],
    ];
    for (const [{ out }, file] of cases) {
      assert.match(out, /checkout: blocked[^]*run the tests again/);
      assert.ok(out.includes(`The file that changed last is ${file}\n`), out);
    }
    assert.match(cases[1][0].out, /--source "src\/\*\.css" --verdict <verdict> --by/);
    assert.equal((await check(source, 'passed')).exit, 0);
    assert.deepEqual(records(source).map(({ verdict }) => verdict).sort(), ['blocked', 'pass']);
  });

  it('a report from before the last change of the criteria is blocked', async (t) => {
    const feature = setup(t);
    feature.editNode('handoff.json', 'AC-book-aaaa', { title: 'Something else' });
    setTime(feature, `${feature.dir}/handoff.json`, '2099-01-01');
    const { out } = await check(feature, 'passed', '--verdict', 'blocked');
    assert.match(out, /checkout: blocked[^]*run the tests again[^]*changed last is .*handoff\.json/);
  });

  it('a verdict that is better than the computed one is refused, a worse one is recorded', async (t) => {
    const feature = setup(t);
    for (const [name, given] of [['failed', 'pass'], ['failed', 'blocked'], ['failed', 'not-verified'], ['no-tests', 'pass']]) {
      const { exit, out } = await check(feature, name, '--verdict', given);
      assert.equal(exit, 1, out);
      assert.match(out, new RegExp(`No evidence was recorded: .*"${given}"[^]*Give --verdict ${name === 'failed' ? 'fail' : 'blocked'} to [^]*AC-book-aaaa`));
      assert.doesNotMatch(out, /Leave out --verdict/);
    }
    assert.deepEqual(records(feature), []);
    assert.equal((await check(feature, 'passed', '--verdict', 'pass')).exit, 0);
    const worse = await check(feature, 'passed', '--verdict', 'fail');
    assert.match(worse.out, /checkout: fail[^]*report alone gives pass/);
    const failed = records(feature).find(({ verdict }) => verdict === 'fail');
    assert.equal(failed.details.computed, 'pass');
  });

  it('says so when blocked is recorded in place of not-verified', async (t) => {
    const feature = setup(t);
    const { exit, out } = await check(feature, 'no-tests', '--verdict', 'not-verified');
    assert.equal(exit, 0, out);
    assert.match(out, /checkout: blocked\n[^\n]*blocked is recorded and not your not-verified, because the report does not count/);
    assert.equal(records(feature)[0].verdict, 'blocked');
    assert.doesNotMatch((await check(feature, 'no-tests', '--verdict', 'blocked')).out, /not-verified/);
  });

  it('asks for the verdict of the reviewer, whatever the report shows', async (t) => {
    const feature = setup(t);
    for (const name of ['passed', 'failed']) {
      feature.write('reports/run.json', fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8'));
      const { exit, out } = await ux(feature.root, 'evidence', 'checkout', 'ux-verification', '--tool', 'playwright',
        '--report', 'reports/run.json', '--by', 'ux-qa:q-1');
      assert.equal(exit, 2, out);
      assert.match(out, /--verdict is missing[^\n]*verdict of the reviewer/);
    }
    assert.deepEqual(records(feature), []);
  });

  it('a pass without a report is refused as long as the feature has criteria, a worse verdict is recorded', async (t) => {
    const feature = setup(t);
    feature.write('reports/run.json', '{}');
    const say = (...more) => ux(feature.root, 'evidence', 'checkout', 'ux-verification', '--by', 'ux-qa:q-1', ...more);
    for (const more of [[], ['--report', 'reports/run.json']]) {
      const { exit, out } = await say('--verdict', 'pass', ...more);
      assert.equal(exit, 1, out);
      assert.match(out, /No evidence was recorded: .*criteria[^]*npx playwright test --reporter=json/);
      assert.match(out, /evidence checkout ux-verification --tool playwright --report \S+ --verdict <verdict> --by <role>:<agent-id>/);
    }
    assert.deepEqual(records(feature), []);
    for (const verdict of ['fail', 'blocked', 'not-verified']) assert.equal((await say('--verdict', verdict)).exit, 0);
    assert.equal(records(feature).length, 3);
  });

  it('a pass without a report is recorded for work without criteria', async (t) => {
    const feature = setup(t, { changeType: 'bugfix', criteria: [] });
    const { exit, out } = await ux(feature.root, 'evidence', 'checkout', 'ux-verification', '--verdict', 'pass', '--by', 'ux-qa:q-1');
    assert.equal(exit, 0, out);
    assert.equal(records(feature)[0].verdict, 'pass');
  });

  it('a bug fix without criteria needs one test that ran and passed', async (t) => {
    const feature = setup(t, { changeType: 'bugfix', criteria: [] });
    assert.match((await check(feature, 'passed')).out, /checkout: pass/);
    assert.match((await check(feature, 'list')).out, /checkout: blocked/);
  });

  it('refuses a call that it cannot judge, and records nothing', async (t) => {
    const feature = setup(t);
    const noFiles = setup(t);
    noFiles.edit('handoff.json', (data) => { data.nodes = data.nodes.filter(({ kind }) => kind === 'AC'); });
    for (const { write } of [feature, noFiles]) write('ok.json', fs.readFileSync(path.join(FIXTURES, 'passed.json'), 'utf8'));
    feature.write('cut.json', fs.readFileSync(path.join(FIXTURES, 'passed.json'), 'utf8').slice(0, 900));
    feature.write('jest.json', { numTotalTests: 1, testResults: [], startTime: 1 });
    feature.write('empty.json', '');
    feature.write('nested.json', '['.repeat(200_000));
    fs.writeFileSync(path.join(feature.root, 'huge.json'), '');
    fs.truncateSync(path.join(feature.root, 'huge.json'), 65 * 1024 * 1024);
    const run = (tool, ...more) => ux(feature.root, 'evidence', 'checkout', 'ux-verification', '--tool', tool, '--by', 'r:1', '--verdict', 'pass', ...more);
    const results = await Promise.all([
      run('cypress', '--report', 'ok.json'), run('constructor', '--report', 'ok.json'), run('playwright'), run('', '--report', 'ok.json'),
      run('playwright', '--report', 'gone.json'), run('playwright', '--report', 'src'), run('playwright', '--report', '../ok.json'),
      run('playwright', '--report', 'cut.json'), run('playwright', '--report', 'jest.json'), run('playwright', '--report', 'empty.json'),
      run('playwright', '--report', 'nested.json'), run('playwright', '--report', 'huge.json'),
      ux(feature.root, 'evidence', 'checkout', 'frontend-review', '--tool', 'playwright', '--report', 'ok.json', '--verdict', 'pass', '--by', 'r:1'),
      ux(noFiles.root, 'evidence', 'checkout', 'ux-verification', '--tool', 'playwright', '--report', 'ok.json', '--verdict', 'pass', '--by', 'r:1'),
      ux(feature.root, 'evidence', 'checkout', 'ux-verification', '--report', 'ok.json', '--by', 'r:1'),
    ]);
    const expected = [
      [2, /"cypress" is not known. Use one of playwright/], [2, /"constructor" is not known/], [2, /--report is missing/], [2, /--tool/],
      [1, /gone\.json cannot be read/], [1, /src cannot be read/], [1, /\.\.\/ok\.json cannot be read/],
      [1, /cut\.json is not[^]*PLAYWRIGHT_JSON_OUTPUT_FILE/], [1, /jest\.json is not/], [1, /empty\.json is not/],
      [1, /nested\.json is not/], [1, /huge\.json is larger than 64 MB/],
      [2, /ux-verification/], [1, /--source/], [2, /--verdict is missing[^]*Usage/],
    ];
    results.forEach(({ exit, out }, i) => {
      assert.equal(exit, expected[i][0], out);
      assert.match(out, expected[i][1]);
      assert.doesNotMatch(out, /^\s+at /m);
    });
    for (const one of [feature, noFiles]) assert.deepEqual(records(one), []);
  });
});
