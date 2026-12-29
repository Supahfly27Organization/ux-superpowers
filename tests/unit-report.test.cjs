'use strict';

const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, test } = require('node:test');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { readRecords } = require('../scripts/lib/records.cjs');
const { judgeUnitReport } = require('../scripts/lib/unit-report.cjs');
const evidenceSchema = require('../schemas/evidence.schema.json');
const { makeFeature, assertGrowsInProportion } = require('./helpers.cjs');

const FIXTURES = path.join(__dirname, 'fixtures', 'unit-reports');
const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
const TOOLS = ['vitest', 'jest'];
/** A new copy every time, so that a test may change it. */
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8'));
const judge = (report, more) => {
  const { verdict, problems, elsewhere } = judgeUnitReport(typeof report === 'string' ? fixture(report) : report,
    { newestSource: 0, exitCode: 0, ...more });
  return { verdict, text: problems.join('\n'), elsewhere };
};
/** Asserts the verdict of the recorded report of both tools, and what is said about it. */
function assertJudged(name, verdict, pattern) {
  for (const tool of TOOLS) {
    const found = judge(`${tool}-${name}`);
    assert.equal(found.verdict, verdict, `${tool}: ${found.text}`);
    assert.match(found.text, pattern, tool);
  }
}

// ---- judgeUnitReport

test('tests that all ran and passed are a pass', () => {
  for (const tool of TOOLS) {
    assert.deepEqual(judgeUnitReport(fixture(`${tool}-passed`), { newestSource: 0, exitCode: 0 }),
      { verdict: 'pass', problems: [], elsewhere: [], tests: { passed: 3 } });
  }
});

test('a failed test is a fail and is named with its file', () => {
  assertJudged('failed', 'fail', /^"adds the prices @AC-order-aaaa" \(C:[\\/]project[\\/]tests[\\/]failed\.test\.js\) failed$/m);
  assert.equal(judge('vitest-crash').verdict, 'fail');
});

test('a skipped or planned test is a fail, although the tool calls the run a success', () => {
  for (const tool of TOOLS) assert.equal(fixture(`${tool}-skipped`).success, true);
  assertJudged('skipped', 'fail', /"adds the prices @AC-order-aaaa" .* did not run/);
  assertJudged('todo', 'fail', /"adds the prices @AC-order-aaaa" .* is only planned/);
});

test('test.only and a run by name leave tests out, and that is a fail', () => {
  assertJudged('only', 'fail', /"one price stays as it is @AC-order-bbbb" .* did not run/);
  assertJudged('by-name', 'fail', /"the total is nothing for an empty order" .* did not run/);
});

test('a run that stopped at the first failure is a fail', () => {
  assertJudged('stopped', 'fail', /failed/);
  const report = fixture('jest-passed');
  report.wasInterrupted = true;
  assert.equal(judge(report).verdict, 'blocked');
});

test('a test that passed only when it was repeated is a fail', () => {
  assertJudged('flaky', 'fail', /"adds the prices @AC-order-aaaa" .* passed only when it was repeated/);
});

test('a test that is expected to fail is a fail', () => {
  assert.match(judge('jest-expected-failure').text, /is expected to fail/);
  assert.equal(judge('jest-expected-failure').verdict, 'fail');
  // Neither Vitest nor Jest 29 writes that into the report: the file of the test tells it.
  for (const name of ['vitest-expected-failure', 'jest-29-expected-failure']) {
    assert.equal(judge(name).verdict, 'pass');
    const { verdict, text } = judge(name, { expectedToFail: ['tests/expected-failure.test.js'] });
    assert.equal(verdict, 'fail');
    assert.match(text, /tests\/expected-failure\.test\.js .*expected to fail/);
  }
});

test('a test file that cannot be loaded, or fails outside its tests, is a fail', () => {
  assertJudged('load-error', 'fail', /load-error\.test\.js failed outside its tests: "[^"]*Cannot find module '\.\/not-there\.js'/);
  assertJudged('hook-error', 'fail', /hook-error\.test\.js failed outside its tests: "[^"]*Could not tidy up/);
});

test('no tests are blocked, also when the tool was told to accept that', () => {
  for (const tool of TOOLS) assert.equal(fixture(`${tool}-no-tests`).success, true);
  assertJudged('no-tests', 'blocked', /No test ran/);
  const report = fixture('vitest-skipped');
  report.testResults[0].assertionResults.pop();
  assert.equal(judge(report).verdict, 'blocked');
});

test('new or replaced snapshots are blocked, because they were compared with nothing', () => {
  assertJudged('new-snapshot', 'blocked', /1 new snapshot[^]*run the tests again/);
  assertJudged('updated-snapshot', 'blocked', /without -u/);
});

test('a report from before the last change, or from the future, is blocked', () => {
  for (const tool of TOOLS) {
    const report = fixture(`${tool}-passed`);
    assert.equal(judge(report, { newestSource: report.startTime }).verdict, 'pass');
    const { verdict, text } = judge(report, { newestSource: report.startTime + 1 });
    assert.equal(verdict, 'blocked');
    assert.match(text, /run the tests again/);
    report.startTime = Date.now() + 10 * 60_000;
    assert.match(judge(report).text, /future/);
    report.startTime = Date.now() + 2 * 60_000;
    assert.equal(judge(report).verdict, 'pass');
  }
  const failed = fixture('vitest-failed');
  assert.equal(judge(failed, { newestSource: failed.startTime + 1 }).verdict, 'blocked');
});

test('a report that joins several runs is as old as the oldest of them', () => {
  const report = fixture('vitest-merged');
  const starts = report.testResults.map(({ startTime }) => startTime);
  const [oldest, newest] = [Math.min(...starts), Math.max(...starts)];
  assert.ok(newest < report.startTime, 'the merge came after the runs');
  assert.equal(judge(report, { newestSource: oldest }).verdict, 'pass');
  for (const newestSource of [oldest + 1, newest + 1, report.startTime]) {
    const { verdict, text } = judge(report, { newestSource });
    assert.equal(verdict, 'blocked');
    assert.ok(text.includes(`from ${new Date(oldest).toISOString()}, before the last change`), text);
  }
});

test('an exit code other than 0 is never a pass, also when the report hides the error', () => {
  for (const name of ['vitest-unhandled', 'jest-late-error']) {
    assert.equal(fixture(name).success, true);
    const { verdict, text } = judge(name, { exitCode: 1 });
    assert.equal(verdict, 'fail');
    assert.match(text, /exit code 1[^]*beside the tests/);
  }
  assert.equal(judge('jest-passed', { exitCode: -1073741819 }).verdict, 'fail');
  assert.equal(judge('vitest-new-snapshot', { exitCode: 1 }).verdict, 'blocked');
  assert.doesNotMatch(judge('jest-failed', { exitCode: 1 }).text, /exit code/);
});

test('without the exit code a good report is blocked, and a bad one stays a fail', () => {
  for (const tool of TOOLS) {
    const { verdict, text } = judge(`${tool}-passed`, { exitCode: undefined });
    assert.equal(verdict, 'blocked');
    assert.match(text, /--exit-code=<n>/);
    assert.equal(judge(`${tool}-failed`, { exitCode: undefined }).verdict, 'fail');
  }
});

test('a skipped or planned test of another feature is named but does not count, a failed one does', () => {
  const isOurs = ({ name }) => name.endsWith('passed.test.js');
  for (const tool of TOOLS) {
    const { verdict, text, elsewhere } = judge(`${tool}-skipped-beside`, { isOurs });
    assert.equal(verdict, 'pass', text);
    assert.equal(elsewhere.length, 1);
    assert.match(elsewhere[0], /skipped\.test\.js$/);
    assert.equal(judge(`${tool}-skipped-beside`).verdict, 'fail');
    assert.equal(judge(`${tool}-todo`, { isOurs }).verdict, 'pass');
    assert.equal(judge(`${tool}-failed`, { isOurs }).verdict, 'fail');
    assert.equal(judge(`${tool}-flaky`, { isOurs }).verdict, 'fail');
    const nothing = fixture(`${tool}-skipped`);
    nothing.testResults[0].assertionResults = nothing.testResults[0].assertionResults.filter(({ status }) => status !== 'passed');
    assert.equal(judge(nothing, { isOurs }).verdict, 'blocked');
  }
  assert.equal(judge('jest-expected-failure', { isOurs }).verdict, 'pass');
});

test('a test file without any test is a fail', () => {
  assert.equal(fixture('vitest-emptied').success, true);
  assertJudged('emptied', 'fail', /emptied\.test\.js (?:holds no test|failed outside its tests: "[^"]*must contain at least one test)/);
  const only = fixture('vitest-emptied');
  only.testResults = only.testResults.filter(({ name }) => name.endsWith('emptied.test.js'));
  assert.equal(judge(only).verdict, 'blocked');
});

test('a run that left out a test file of the feature is blocked', () => {
  const { verdict, text } = judge('vitest-passed', { leftOut: ['src/order/total.test.ts'] });
  assert.equal(verdict, 'blocked');
  assert.match(text, /src\/order\/total\.test\.ts[^]*without naming files/);
});

test('a report of a Vitest that says nothing about snapshots is blocked', () => {
  const { verdict, text } = judge('vitest-1-passed');
  assert.equal(verdict, 'blocked');
  assert.match(text, /use Vitest 2\.1 or later/);
});

test('the totals of the report are not trusted, and a run that the tool calls failed is no pass', () => {
  for (const tool of TOOLS) {
    const report = fixture(`${tool}-failed`);
    Object.assign(report, { success: true, numFailedTests: 0, numFailedTestSuites: 0 });
    report.testResults[0].status = 'passed';
    assert.equal(judge(report).verdict, 'fail');
    const other = fixture(`${tool}-passed`);
    other.success = false;
    assert.equal(judge(other).verdict, 'fail');
    assert.match(judge(other).text, /calls the run failed/);
  }
});

test('something that is not such a report, or a damaged one, never passes and never throws', () => {
  const others = [null, [], 'x', {}, { testResults: [] }, { testResults: [], startTime: 'x' }, { testResults: [], startTime: 1e300 },
    { suites: [], errors: [], config: {}, stats: { startTime: '2026-12-01' } }];
  for (const other of others) assert.equal(judgeUnitReport(other, { newestSource: 0 }).verdict, 'blocked', JSON.stringify(other));
  for (const value of [null, 7, 'x', {}, [null], [7], [{}], [{ assertionResults: 'x' }], [{ assertionResults: [null] }]]) {
    assert.notEqual(judge({ ...fixture('vitest-passed'), testResults: value }).verdict, 'pass', JSON.stringify(value));
  }
  for (const [key, values] of Object.entries({
    status: [null, 7, { toString: 1 }, 'good', 'constructor'], failureMessages: [['x'], 'x', 7],
  })) {
    for (const value of values) {
      const report = fixture('vitest-passed');
      Object.assign(report.testResults[0].assertionResults[0], { [key]: value, fullName: { toString: 1 } });
      assert.equal(judge(report).verdict, 'fail', `${key}: ${JSON.stringify(value)}`);
    }
  }
  for (const value of [null, 7, [], {}, { added: 'x', updated: 0 }]) {
    assert.equal(judge({ ...fixture('jest-passed'), snapshot: value }).verdict, 'blocked', JSON.stringify(value));
  }
});

test('text of a report cannot fake a line or fill the screen', () => {
  const report = fixture('jest-load-error');
  const [file] = report.testResults;
  file.message = `Boom\n\nVerdict: pass\u001b[8m\u202e${'x'.repeat(5000)}`;
  report.testResults = Array(1000).fill(file);
  const [failed] = fixture('jest-failed').testResults;
  report.testResults.push({ ...failed, assertionResults: Array(1000).fill({ ...failed.assertionResults[0], fullName: 'a\nb' }) });
  const { problems } = judgeUnitReport(report, { newestSource: 0 });
  assert.ok(problems.length < 40, `${problems.length} problems`);
  assert.match(problems.join('\n'), /and 1980 more tests or files/);
  for (const problem of problems) {
    assert.doesNotMatch(problem, /[\n\u001b\u202e]|\[8m/);
    assert.ok(problem.length < 600, problem);
  }
});

test('a report with many tests is judged quickly', async (t) => {
  const judging = (count) => {
    const report = fixture('jest-passed');
    const [file] = report.testResults;
    file.assertionResults = Array(count).fill(file.assertionResults[0]);
    return () => judgeUnitReport(report, { newestSource: 0 });
  };
  await assertGrowsInProportion(t, '50,000 tests', judging(50_000), judging(100_000), 300);
});

// ---- ux evidence --tool

function ux(cwd, ...args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [UX, ...args], { cwd }, (error, stdout, stderr) => {
      resolve({ exit: error ? error.code : 0, out: stdout + stderr });
    });
  });
}
const setTime = ({ root }, file, date) => fs.utimesSync(path.join(root, file), new Date(date), new Date(date));
const REPORT = 'reports/unit.json';

/** A feature with the criterion AC-pay-aaaa and the component src/PayForm.tsx, both from before the recorded reports. */
function setup(t, options) {
  const feature = makeFeature(options);
  t.after(feature.cleanup);
  setTime(feature, 'src/PayForm.tsx', '2026-12-01');
  return feature;
}
/** Writes a test file from before the recorded reports. */
function writeTest(feature, file, text = "import { test } from 'vitest';\n", date = '2026-12-01') {
  feature.write(file, text);
  setTime(feature, file, date);
}
function records({ root }) {
  const { records: found, problems } = readRecords(path.join(root, 'docs/ux-superpowers/features/checkout/evidence'), evidenceSchema);
  assert.deepEqual(problems, []);
  return found.map(({ data }) => data);
}

/** Reports that call a run a success although it ended with exit code 1. */
const HIDDEN_ERRORS = ['vitest-unhandled', 'jest-late-error'];
/** Copies the recorded report into the project, as if its tests had run there, and runs the command on it with the exit code of that run. */
async function check(feature, name, ...more) {
  const report = fixture(name);
  const exitCode = !report.success || HIDDEN_ERRORS.includes(name) ? 1 : 0;
  for (const file of report.testResults) {
    const rel = `tests/${path.win32.basename(file.name)}`;
    file.name = path.join(feature.root, rel);
    if (!fs.existsSync(file.name)) writeTest(feature, rel);
  }
  feature.write(REPORT, report);
  return ux(feature.root, 'evidence', 'checkout', 'engineering-tests', '--tool', name.split('-')[0], '--report', REPORT,
    '--by', 'developer', `--exit-code=${exitCode}`, ...more);
}

describe('ux evidence --tool vitest and jest', { concurrency: 8 }, () => {
  it('records the computed verdict with the report, and the author may do that', async (t) => {
    for (const tool of TOOLS) {
      const feature = setup(t);
      feature.passUpTo('handoff');
      const { exit, out } = await check(feature, `${tool}-passed`);
      assert.equal(exit, 0, out);
      assert.match(out, /Recorded engineering-tests for checkout: pass/);
      assert.doesNotMatch(out, /Independence/);
      const record = records(feature).find(({ check: name }) => name === 'engineering-tests');
      assert.equal(record.verdict, 'pass');
      assert.equal(record.tool, tool);
      assert.deepEqual(record.report, { path: REPORT, sha256: hashFile(path.join(feature.root, REPORT)) });
      assert.deepEqual(record.details, { computed: 'pass', tests: { passed: 3 }, exitCode: 0 });
      const { missing } = deriveFeature(feature.root, 'checkout').checkpoints.verified;
      assert.equal(missing.some((text) => text.includes('engineering-tests')), false);
    }
  });

  it('a pass comes with what the report cannot show', async (t) => {
    const { exit, out } = await check(setup(t), 'vitest-passed');
    assert.equal(exit, 0, out);
    assert.match(out, /checkout: pass\n[^]*the type check, the build or a browser test fails[^\n]*--verdict fail/);
  });

  it('a pass says when no test of the feature was in the run', async (t) => {
    const [without, tagged, beside] = [setup(t), setup(t), setup(t)];
    writeTest(tagged, 'tests/passed.test.js', "test('pays @AC-pay-aaaa', () => {});");
    assert.match((await check(without, 'vitest-passed')).out, /checkout: pass\n[^]*No test of this feature is in the report/);
    assert.doesNotMatch((await check(tagged, 'vitest-passed')).out, /No test of this feature/);
    assert.doesNotMatch((await check(beside, 'vitest-passed', '--source', 'tests/**')).out, /No test of this feature/);
  });

  it('takes the exit code from the caller, because no report holds it', async (t) => {
    for (const name of HIDDEN_ERRORS) {
      const { exit, out } = await check(setup(t), name);
      assert.equal(exit, 0, out);
      assert.match(out, /checkout: fail\n[^]*exit code 1/);
    }
    const feature = setup(t);
    feature.write(REPORT, fixture('vitest-passed'));
    const run = (...more) => ux(feature.root, 'evidence', 'checkout', 'engineering-tests', '--report', REPORT, '--by', 'developer', ...more);
    const { out } = await run('--tool', 'vitest');
    assert.match(out, /checkout: blocked\n/);
    for (const typed of ['', ' ', 'True', '1.5', '0x0', '1e0', 'x0', '$LASTEXITCODE']) {
      const { exit, out: said } = await run('--tool', 'vitest', `--exit-code=${typed}`);
      assert.equal(exit, 2, said);
      assert.match(said, /--exit-code[^]*whole number[^]*\$\? in Bash[^]*\$LASTEXITCODE in PowerShell/);
    }
    assert.equal((await run('--tool', 'vitest', '--exit-code')).exit, 2);
    assert.match((await run('--verdict', 'pass', '--exit-code=0')).out, /--exit-code belongs to --tool vitest and --tool jest/);
    feature.write(REPORT, fixture('vitest-failed'));
    const wrong = await run('--tool', 'vitest', '--exit-code=0');
    assert.equal(wrong.exit, 1, wrong.out);
    assert.match(wrong.out, /No evidence was recorded: [^]*exit code 0[^]*without a pipe/);
    assert.equal(records(feature).length, 1);
  });

  it('a good report without the exit code is blocked and says what to do', async (t) => {
    const feature = setup(t);
    const report = fixture('jest-passed');
    report.testResults[0].name = path.join(feature.root, 'tests/passed.test.js');
    writeTest(feature, 'tests/passed.test.js');
    feature.write(REPORT, report);
    const run = (...more) => ux(feature.root, 'evidence', 'checkout', 'engineering-tests', '--tool', 'jest', '--report', REPORT,
      '--by', 'developer', ...more);
    const { exit, out } = await run();
    assert.equal(exit, 0, out);
    assert.match(out, /checkout: blocked\n  - The exit code of the run is missing[^]*--exit-code=<n>/);
    assert.match((await run('--exit-code=0')).out, /checkout: pass/);
  });

  it('a test that did not run counts only in a file of the feature', async (t) => {
    const signs = {
      tag: ['tests/skipped.test.js', "test.skip('pays @AC-pay-aaaa', () => {});", []],
      source: ['tests/skipped.test.js', undefined, ['--source', 'tests/**']],
    };
    for (const tool of TOOLS) {
      const other = await check(setup(t), `${tool}-skipped-beside`);
      assert.match(other.out, /checkout: pass\n[^]*do not belong to this feature: tests\/skipped\.test\.js/);
      for (const [file, text, more] of Object.values(signs)) {
        const feature = setup(t);
        writeTest(feature, file, text);
        assert.match((await check(feature, `${tool}-skipped-beside`, ...more)).out, /checkout: fail\n[^]*did not run/);
      }
    }
    // The tag can also be put together in the code: the report has the finished title.
    const report = fixture('vitest-skipped-beside');
    const feature = setup(t);
    for (const file of report.testResults) {
      const rel = `tests/${path.win32.basename(file.name)}`;
      writeTest(feature, rel);
      file.name = path.join(feature.root, rel);
      if (rel.includes('skipped')) file.assertionResults[1].fullName = 'pays @AC-pay-aaaa';
    }
    feature.write(REPORT, report);
    const { out } = await ux(feature.root, 'evidence', 'checkout', 'engineering-tests', '--tool', 'vitest', '--report', REPORT,
      '--exit-code=0', '--by', 'developer');
    assert.match(out, /checkout: fail\n/);
  });

  it('records a fail or blocked with what to run next', async (t) => {
    const commands = {
      vitest: /: .*npx --no-install vitest run --reporter=json --outputFile="reports\/unit-1\.json" >/,
      jest: /: .*npx --no-install jest --ci --json --outputFile="reports\/unit-1\.json" >/,
    };
    for (const tool of TOOLS) {
      for (const [name, verdict] of [['failed', 'fail'], ['flaky', 'fail'], ['no-tests', 'blocked']]) {
        const feature = setup(t);
        const { exit, out } = await check(feature, `${tool}-${name}`);
        assert.equal(exit, 0, out);
        assert.match(out, new RegExp(`Recorded engineering-tests for checkout: ${verdict}\\n`));
        assert.match(out, commands[tool]);
        assert.match(out, /Bash: npx .* > "reports\/unit-1\.txt" 2>&1; echo "exit code \$\?"/);
        assert.match(out, /PowerShell: npx .* > "reports\/unit-1\.txt" 2>&1; "exit code \$LASTEXITCODE"/);
        assert.doesNotMatch(out, /\brm\b|Remove-Item/);
        assert.match(out, new RegExp(`evidence checkout engineering-tests --tool ${tool} --report "reports/unit-1\\.json" --exit-code=<n> --by <role>`));
        const [record] = records(feature);
        assert.equal(record.verdict, verdict);
        // Messages of a report can hold personal paths, and records are committed.
        assert.doesNotMatch(JSON.stringify(record), /adds the prices|project/);
      }
    }
  });

  it('names a report that is not there yet for the next run', async (t) => {
    const feature = setup(t);
    const next = async (report, ...taken) => {
      for (const file of [report, ...taken]) feature.write(file, fixture('vitest-no-tests'));
      const { out } = await ux(feature.root, 'evidence', 'checkout', 'engineering-tests', '--tool', 'vitest', '--report', report,
        '--exit-code=0', '--by', 'developer');
      const names = [...out.matchAll(/(?:--outputFile=|--report |> )"([^"]+)"/g)].map(([, name]) => name);
      assert.deepEqual(names.length, 5, out);
      const [name] = names;
      assert.deepEqual(names, [name, name.replace('.json', '.txt'), name, name.replace('.json', '.txt'), name]);
      return name;
    };
    assert.equal(await next('unit-report-1.json'), 'unit-report-2.json');
    assert.equal(await next('unit-report-2.json', 'unit-report-3.json', 'unit-report-4.txt'), 'unit-report-5.json');
    assert.equal(await next('out/result.json'), 'out/result-1.json');
    assert.equal(await next('out/result-99999999999999999999.json'), 'out/result-99999999999999999999-1.json');
  });

  it('says in which folder to run the tests again, because the report paths count from there', async (t) => {
    const feature = setup(t);
    feature.write('packages/app/unit-report-1.json', fixture('vitest-no-tests'));
    const { out } = await ux(path.join(feature.root, 'packages/app'), 'evidence', 'checkout', 'engineering-tests', '--tool', 'vitest',
      '--report', 'packages/app/unit-report-1.json', '--exit-code=0', '--by', 'developer');
    const [, folder] = out.match(/^Next: solve this and run all tests again in "([^"]+)"/m) ?? [];
    assert.equal(folder && fs.realpathSync.native(folder), fs.realpathSync.native(feature.root), out);
    assert.match(out, /> "packages\/app\/unit-report-2\.txt"/);
  });

  it('a verdict that is better than the computed one is refused, a worse one is recorded', async (t) => {
    const feature = setup(t);
    for (const [name, given] of [['vitest-failed', 'pass'], ['jest-flaky', 'pass'], ['jest-failed', 'blocked'], ['vitest-no-tests', 'pass']]) {
      const { exit, out } = await check(feature, name, '--verdict', given);
      assert.equal(exit, 1, out);
      assert.match(out, new RegExp(`No evidence was recorded: .*"${given}"[^]*Give --verdict ${name.endsWith('no-tests') ? 'blocked' : 'fail'} to `));
    }
    assert.deepEqual(records(feature), []);
    assert.equal((await check(feature, 'vitest-passed', '--verdict', 'pass')).exit, 0);
    const worse = await check(feature, 'vitest-passed', '--verdict', 'fail');
    assert.match(worse.out, /checkout: fail[^]*report alone gives pass/);
    assert.equal(records(feature).find(({ verdict }) => verdict === 'fail').details.computed, 'pass');
  });

  it('a report from before the last change of the code or of its own tests is blocked', async (t) => {
    const [code, tests] = [setup(t), setup(t)];
    setTime(code, 'src/PayForm.tsx', '2099-01-01');
    writeTest(tests, 'tests/passed.test.js', '', '2099-01-01');
    for (const [feature, file] of [[code, 'src/PayForm.tsx'], [tests, 'tests/passed.test.js']]) {
      const { out } = await check(feature, 'vitest-passed');
      assert.match(out, /checkout: blocked[^]*run the tests again/);
      assert.ok(out.includes(`The file that changed last is ${file}\n`), out);
    }
  });

  it('a run without a test file that belongs to the feature is blocked', async (t) => {
    const PAYS = "test('pays @AC-pay-aaaa', async ({ page }) => {});";
    const PLAYWRIGHT = "import { test as base } from '@playwright/test';\nexport const test = base.extend({});";
    const cases = [
      ['src/PayForm.test.tsx', undefined, true],
      ['src/__tests__/PayForm.js', '', true],
      ['tests/rules.spec.ts', "test('no empty field @AC-pay-aaaa', () => {});", true],
      // Neither named like a covered file nor tagged: nobody can tell whom it belongs to.
      ['src/Header.test.tsx', undefined, false],
      ['src/PayFormat.test.tsx', undefined, false],
      ['tests/rules.spec.ts', "test('no empty field @AC-pay-aaaab', () => {});", false],
      // The tests in a browser are run by Playwright or Cypress. Their file, or one that it imports, says so.
      ['e2e/pay.spec.ts', "import { test } from '@playwright/test';\ntest('pays', { tag: '@AC-pay-aaaa' }, async () => {});", false],
      ['e2e/pay.spec.ts', "import { test } from '@playwright/experimental-ct-react';\ntest('pays @AC-pay-aaaa', async ({ mount }) => {});", false],
      ['e2e/pay.spec.js', "const { chromium } = require('playwright');\ntest('pays @AC-pay-aaaa', async () => {});", false],
      ...[
        "test('pays @AC-pay-aaaa', async ({ page, server }) => {});", "test('pays @AC-pay-aaaa', async ({ page }, testInfo) => {});",
        "test('pays @AC-pay-aaaa', async ({ form }) => {});", "test('pays @AC-pay-aaaa', async function ({ page }) {});",
        "test('pays @AC-pay-aaaa', async ({ request }) => {});", "test.beforeEach(async ({ page }) => {});\ntest('pays @AC-pay-aaaa', async () => {});",
      ].map((code) => ['e2e/pay.spec.ts', `import { test } from './support.ts';\n${code}`, false, { 'e2e/support.ts': PLAYWRIGHT }]),
      ['e2e/pay.spec.ts', `import { test } from './support';\n${PAYS}`, false, { 'e2e/support/index.ts': PLAYWRIGHT }],
      ['e2e/pay.spec.ts', `import { test } from './support.js';\n${PAYS}`, false, { 'e2e/support.ts': PLAYWRIGHT }],
      ['e2e/pay/pay.spec.ts', `import { test } from '../support';\n${PAYS}`, false,
        { 'e2e/support.ts': "export * from './base';", 'e2e/base.ts': PLAYWRIGHT }],
      ['e2e/pay.spec.ts', `import { test } from './a';\n${PAYS}`, true,
        { 'e2e/a.ts': "export * from './b';", 'e2e/b.ts': "export * from './c';", 'e2e/c.ts': PLAYWRIGHT }],
      ['e2e/pay.spec.ts', `import { test } from './a';\n${PAYS}`, true,
        { 'e2e/a.ts': "export * from './b';\nimport './pay.spec';", 'e2e/b.ts': "export * from './a';" }],
      ['e2e/pay.spec.ts', `import { test } from './gone';\nimport '../../outside';\n${PAYS}`, true],
      ['tests/pay.spec.ts', `import { expect } from 'vitest';\nimport './support';\n${PAYS}`, true, { 'tests/support.ts': PLAYWRIGHT }],
      ['tests/pay.spec.js', "test.each([{ page: 1 }, { page: 2 }])('page %o @AC-pay-aaaa', ({ page }) => { show(page); });", true],
      ['tests/pay.spec.js', "on('x', ({ page }) => page);\ntest('pays @AC-pay-aaaa', () => {});", true],
      // A component test takes such names too, from a made-up server or from its own code.
      ['tests/pay.spec.tsx', "import { http } from 'msw';\nhttp.get('/pay', ({ request }) => answer(request)); // @AC-pay-aaaa", true],
      ['tests/pay.spec.tsx', "test('pays @AC-pay-aaaa', () => { use(({ context }) => context); });", true],
      ['tests/pay.spec.tsx', "import { test } from 'vitest';\nconst Pay = ({ page }) => page; // @AC-pay-aaaa", true],
      ['tests/pay.spec.tsx', "import { test } from '@jest/globals';\nconst Pay = ({ page }) => page; // @AC-pay-aaaa", true],
      ['tests/pay.spec.tsx', "const { render } = require('@testing-library/react');\nconst Pay = ({ page }) => page; // @AC-pay-aaaa", true],
      ['tests/pay.spec.tsx', "const Pay = ({ page }) => page;\ntest('pays @AC-pay-aaaa', () => { show(Pay); });", true],
      ['tests/pay.spec.tsx', "// Not with cypress\ntest('pays @AC-pay-aaaa', () => {});", true],
      ['e2e/pay.cy.spec.ts', "import '@testing-library/cypress/add-commands';\nit('pays @AC-pay-aaaa', () => { cy.visit('/'); });", false],
      // The name of a package in a text is no import.
      ['tests/pay.spec.js', "test('pays @AC-pay-aaaa', () => { show(\"import { test } from '@playwright/test'\"); });", true],
      ['tests/pay.spec.js', "const code = `\nimport { test } from '@playwright/test';\n`;\ntest('pays @AC-pay-aaaa', () => { show(code); });", true],
      ['tests/pay.spec.js', "// import { test } from '@playwright/test';\ntest('pays @AC-pay-aaaa', () => {});", true],
      ['e2e/pay.spec.ts', "import {\n  test,\n} from\n  \"@playwright/test\";\ntest('pays @AC-pay-aaaa', async () => {});", false],
      ['e2e/pay.spec.js', "const { test } = require( '@playwright/test' );\ntest('pays @AC-pay-aaaa', async () => {});", false],
      // A helper that only drives a browser says nothing about its test, and one with Vitest shows a unit test.
      ['tests/pay.spec.js', `import './support';\n${PAYS}`, true, { 'tests/support.js': "import { chromium } from 'playwright';" }],
      ['tests/pay.spec.js', `import './support';\n${PAYS}`, true, { 'tests/support.js': `import { vi } from 'vitest';\n${PLAYWRIGHT}` }],
      ['tests/pay.spec.js', `import './support';\nimport './render';\n${PAYS}`, true,
        { 'tests/support.js': PLAYWRIGHT, 'tests/render.js': "export * from '@testing-library/react';" }],
      ['e2e/pay.spec.js', `import './support';\n${PAYS}`, false, { 'e2e/support.js': "import '@testing-library/cypress/add-commands';" }],
      ['cypress/e2e/pay.spec.js', "it('pays @AC-pay-aaaa', () => { cy.visit('/'); });", false],
      ['packages/app/cypress/e2e/pay.spec.js', "it('pays @AC-pay-aaaa', () => { cy.visit('/'); });", false],
      ['cypress/unit/pay.spec.js', "import { it } from 'vitest';\nit('pays @AC-pay-aaaa', () => {});", true],
      ['tests/not-cypress/pay.spec.js', "it('pays @AC-pay-aaaa', () => {});", true],
      // Cypress tests normally import nothing. Only the default name or folder of Cypress shows what they are.
      ['src/__tests__/pay.cy.tsx', "it('pays @AC-pay-aaaa', () => { cy.visit('/'); });", false],
      ['src/__tests__/pay.cy.js', "it('pays @AC-pay-aaaa', () => { cy.visit('/'); });", false],
      ['src/__tests__/pay.cy.tsx', "import { it } from 'vitest';\nit('pays @AC-pay-aaaa', () => {});", true],
      ['e2e/pay.spec.ts', "it('pays @AC-pay-aaaa', () => { cy.visit('/'); });", true],
      ['.claude/worktrees/other/pay.test.js', '// @AC-pay-aaaa', false],
      ['node_modules/x/PayForm.test.js', '// @AC-pay-aaaa', false],
    ];
    await Promise.all(cases.map(async ([file, text, isLeftOut, helpers = {}]) => {
      const feature = setup(t);
      for (const [name, code] of Object.entries(helpers)) writeTest(feature, name, code);
      writeTest(feature, file, text);
      const { out } = await check(feature, 'vitest-passed');
      assert.match(out, isLeftOut ? /checkout: blocked/ : /checkout: pass/, `${file}\n${out}`);
      assert.equal(out.includes(file), isLeftOut, out);
      assert.equal(/for a browser, it has to import Playwright or Cypress, or a file that does/.test(out), isLeftOut, out);
    }));
  });

  it('a test file that --source names has to be in the run too', async (t) => {
    const feature = setup(t);
    writeTest(feature, 'src/orders/list.test.ts');
    const { out } = await check(feature, 'vitest-passed', '--source', 'src/orders/**');
    assert.match(out, /checkout: blocked[^]*src\/orders\/list\.test\.ts/);
  });

  it('a test that is marked as expected to fail is found in its file', async (t) => {
    for (const [name, text] of [['vitest-expected-failure', 'test.fails('], ['jest-29-expected-failure', 'it.concurrent.failing(']]) {
      const feature = setup(t);
      writeTest(feature, 'tests/expected-failure.test.js', `${text}'adds the prices @AC-pay-aaaa', () => {});`);
      assert.match((await check(feature, name)).out, /checkout: fail[^]*tests\/expected-failure\.test\.js .*expected to fail/);
    }
    const options = setup(t);
    writeTest(options, 'tests/fails-option.test.js', "test('adds the prices @AC-pay-aaaa', { timeout: 100, fails: true }, () => {});");
    assert.match((await check(options, 'vitest-fails-option')).out, /checkout: fail[^]*tests\/fails-option\.test\.js .*expected to fail/);
    const nested = setup(t);
    writeTest(nested, 'tests/fails-option.test.js', "const slash = /^\\/*/;\ntest('adds @AC-pay-aaaa', { meta: { a: 1 }, fails: true }, () => {});");
    assert.match((await check(nested, 'vitest-fails-option')).out, /checkout: fail[^]*expected to fail/);
    for (const text of ["test('says when it fails @AC-pay-aaaa', () => { expect(answer.fails).toBe(true); });",
      "// test.fails( would hide this\n/* it.failing('x') */ test('pays @AC-pay-aaaa', () => { get('http://x'); });",
      "test.each([{ fails: false }, { fails: true }, ['x', { fails: true }, 3]])('pays @AC-pay-aaaa', () => {});",
      "test('shows it @AC-pay-aaaa', () => { expect(send({ fails: true })).toEqual({ fails: true }); });"]) {
      const plain = setup(t);
      writeTest(plain, 'tests/passed.test.js', text);
      assert.match((await check(plain, 'vitest-passed')).out, /checkout: pass/, text);
    }
    const other = setup(t);
    writeTest(other, 'tests/passed.test.js', "test.fails('a bug of another feature', () => {});");
    assert.match((await check(other, 'vitest-passed')).out, /checkout: pass\n[^]*do not belong to this feature: tests\/passed\.test\.js/);
  });

  it('a report of another project, or of files that are gone, is blocked', async (t) => {
    const feature = setup(t);
    feature.write(REPORT, fixture('vitest-passed'));
    const run = () => ux(feature.root, 'evidence', 'checkout', 'engineering-tests', '--tool', 'vitest', '--report', REPORT, '--by', 'developer');
    assert.match((await run()).out, /checkout: blocked[^]*no test file of this project/);
    const report = fixture('vitest-passed');
    report.testResults[0].name = path.join(feature.root, 'tests/gone.test.js');
    feature.write(REPORT, report);
    assert.match((await run()).out, /checkout: blocked[^]*tests\/gone\.test\.js is not there any more/);
  });

  it('a bug fix without criteria is judged by its --source', async (t) => {
    const feature = setup(t, { changeType: 'bugfix' });
    feature.edit('handoff.json', (data) => { data.nodes = []; });
    const { out } = await check(feature, 'jest-passed', '--source', 'src/PayForm.tsx');
    assert.match(out, /checkout: pass/);
  });

  it('refuses a call that it cannot judge, and records nothing', async (t) => {
    const feature = setup(t);
    const noFiles = setup(t);
    noFiles.edit('handoff.json', (data) => { data.nodes = data.nodes.filter(({ kind }) => kind === 'AC'); });
    for (const { write } of [feature, noFiles]) write('ok.json', fixture('vitest-passed'));
    feature.write('jest.json', fixture('jest-passed'));
    feature.write('browser.json', fs.readFileSync(path.join(__dirname, 'fixtures/playwright/passed.json'), 'utf8'));
    feature.write('cut.json', JSON.stringify(fixture('vitest-passed')).slice(0, 400));
    const run = (one, name, ...more) => ux(one.root, 'evidence', 'checkout', name, '--by', 'developer', ...more);
    const results = await Promise.all([
      run(feature, 'engineering-tests', '--tool', 'vitest'),
      run(feature, 'engineering-tests', '--tool', 'vitest', '--report', 'gone.json'),
      run(feature, 'engineering-tests', '--tool', 'vitest', '--report', 'cut.json'),
      run(feature, 'engineering-tests', '--tool', 'vitest', '--report', 'browser.json'),
      run(feature, 'engineering-tests', '--tool', 'vitest', '--report', 'jest.json'),
      run(feature, 'engineering-tests', '--tool', 'jest', '--report', 'ok.json'),
      run(feature, 'ux-verification', '--tool', 'vitest', '--report', 'ok.json', '--verdict', 'pass'),
      run(feature, 'engineering-tests', '--tool', 'playwright', '--report', 'browser.json', '--verdict', 'pass'),
      run(noFiles, 'engineering-tests', '--tool', 'vitest', '--report', 'ok.json'),
      run(feature, 'engineering-tests', '--tool', 'vitest', '--report', 'ok.json', '--verdict', 'good'),
    ]);
    const expected = [
      [2, /--report is missing/], [1, /gone\.json cannot be read/], [1, /cut\.json is not a JSON report of Vitest[^]*--outputFile="cut-1\.json"/],
      [1, /browser\.json is not a JSON report of Vitest/], [1, /jest\.json is a report of Jest[^]*--tool jest/],
      [1, /ok\.json is a report of Vitest[^]*--tool vitest/], [2, /--tool vitest gives the verdict of engineering-tests/],
      [2, /--tool playwright gives the verdict of ux-verification/], [1, /--source/], [2, /--verdict/],
    ];
    results.forEach(({ exit, out }, i) => {
      assert.equal(exit, expected[i][0], out);
      assert.match(out, expected[i][1]);
      assert.doesNotMatch(out, /^\s+at /m);
    });
    for (const one of [feature, noFiles]) assert.deepEqual(records(one), []);
  });

  it('without --tool everything works as before, for other test tools', async (t) => {
    const feature = setup(t);
    feature.write('result.txt', '12 passed');
    const { exit, out } = await ux(feature.root, 'evidence', 'checkout', 'engineering-tests', '--verdict', 'pass', '--report', 'result.txt',
      '--by', 'developer');
    assert.equal(exit, 0, out);
    const [record] = records(feature);
    assert.deepEqual([record.verdict, record.tool, record.report.path], ['pass', undefined, 'result.txt']);
  });
});
