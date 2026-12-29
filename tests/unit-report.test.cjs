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
  const { verdict, problems } = judgeUnitReport(typeof report === 'string' ? fixture(report) : report, { newestSource: 0, ...more });
  return { verdict, text: problems.join('\n') };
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
  for (const tool of TOOLS) assert.deepEqual(judgeUnitReport(fixture(`${tool}-passed`), { newestSource: 0 }), { verdict: 'pass', problems: [], tests: { passed: 3 } });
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

/** Copies the recorded report into the project, as if its tests had run there, and runs the command on it. */
async function check(feature, name, ...more) {
  const report = fixture(name);
  for (const file of report.testResults) {
    const rel = `tests/${path.win32.basename(file.name)}`;
    file.name = path.join(feature.root, rel);
    if (!fs.existsSync(file.name)) writeTest(feature, rel);
  }
  feature.write(REPORT, report);
  return ux(feature.root, 'evidence', 'checkout', 'engineering-tests', '--tool', name.split('-')[0], '--report', REPORT,
    '--by', 'developer', ...more);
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
      assert.deepEqual(record.details, { computed: 'pass', tests: { passed: 3 } });
      const { missing } = deriveFeature(feature.root, 'checkout').checkpoints.verified;
      assert.equal(missing.some((text) => text.includes('engineering-tests')), false);
    }
  });

  it('a pass comes with what the report cannot show', async (t) => {
    // The recorded run ended with exit code 1 because of an error beside its test. The report does not say so.
    const { exit, out } = await check(setup(t), 'vitest-unhandled');
    assert.equal(exit, 0, out);
    assert.match(out, /checkout: pass\n[^]*exit code other than 0[^\n]*--verdict fail/);
  });

  it('records a fail or blocked with what to run next', async (t) => {
    const commands = {
      vitest: /Next: .*npx --no-install vitest run --reporter=json --outputFile="reports\/unit\.json"/,
      jest: /Next: .*npx --no-install jest --ci --json --outputFile="reports\/unit\.json"/,
    };
    for (const tool of TOOLS) {
      for (const [name, verdict] of [['failed', 'fail'], ['skipped', 'fail'], ['no-tests', 'blocked']]) {
        const feature = setup(t);
        const { exit, out } = await check(feature, `${tool}-${name}`);
        assert.equal(exit, 0, out);
        assert.match(out, new RegExp(`Recorded engineering-tests for checkout: ${verdict}\\n`));
        assert.match(out, commands[tool]);
        assert.match(out, new RegExp(`evidence checkout engineering-tests --tool ${tool} --report "reports/unit\\.json" --by <role>`));
        const [record] = records(feature);
        assert.equal(record.verdict, verdict);
        // Messages of a report can hold personal paths, and records are committed.
        assert.doesNotMatch(JSON.stringify(record), /adds the prices|project/);
      }
    }
  });

  it('a verdict that is better than the computed one is refused, a worse one is recorded', async (t) => {
    const feature = setup(t);
    for (const [name, given] of [['vitest-failed', 'pass'], ['jest-skipped', 'pass'], ['jest-failed', 'blocked'], ['vitest-no-tests', 'pass']]) {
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
    const cases = [
      ['src/PayForm.test.tsx', undefined, true],
      ['src/__tests__/PayForm.js', '', true],
      ['tests/rules.spec.ts', "test('no empty field @AC-pay-aaaa', () => {});", true],
      // Neither named like a covered file nor tagged: nobody can tell whom it belongs to.
      ['src/Header.test.tsx', undefined, false],
      ['src/PayFormat.test.tsx', undefined, false],
      ['tests/rules.spec.ts', "test('no empty field @AC-pay-aaaab', () => {});", false],
      // The tests in a browser are run by Playwright.
      ['e2e/pay.spec.ts', "import { test } from '@playwright/test';\ntest('pays', { tag: '@AC-pay-aaaa' }, async () => {});", false],
      ['e2e/pay.spec.ts', "import { test } from './support.ts';\ntest('pays @AC-pay-aaaa', async ({ page, server }) => {});", false],
      ['.claude/worktrees/other/pay.test.js', '// @AC-pay-aaaa', false],
      ['node_modules/x/PayForm.test.js', '// @AC-pay-aaaa', false],
    ];
    await Promise.all(cases.map(async ([file, text, isLeftOut]) => {
      const feature = setup(t);
      writeTest(feature, file, text);
      const { out } = await check(feature, 'vitest-passed');
      assert.match(out, isLeftOut ? /checkout: blocked/ : /checkout: pass/, `${file}\n${out}`);
      assert.equal(out.includes(file), isLeftOut, out);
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
      writeTest(feature, 'tests/expected-failure.test.js', `${text}'adds the prices', () => {});`);
      assert.match((await check(feature, name)).out, /checkout: fail[^]*tests\/expected-failure\.test\.js .*expected to fail/);
    }
    const plain = setup(t);
    writeTest(plain, 'tests/passed.test.js', "test('says when it fails', () => { expect(answer.fails).toBe(true); });");
    assert.match((await check(plain, 'vitest-passed')).out, /checkout: pass/);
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
      [2, /--report is missing/], [1, /gone\.json cannot be read/], [1, /cut\.json is not a JSON report of Vitest[^]*--outputFile/],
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
