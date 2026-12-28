'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { coversFor } = require('../scripts/lib/derive.cjs');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { makeFeature } = require('./helpers.cjs');
const {
  UI, FORM, setup, check, assertClean, assertReported, assertNotReported, claimByContract, editForm,
} = require('./check-helpers.cjs');

// ---- open checkpoints and coverage

test('a UI file of a feature with an open checkpoint is an error in block and a warning in warn', (t) => {
  for (const [enforcement, kind] of [['block', 'errors'], ['warn', 'warnings']]) {
    const notReady = setup(t, { make: makeFeature, config: { enforcement } });
    editForm(notReady);
    const first = check(notReady);
    assertReported(first, kind, FORM, 'not ready for code', uxCommand('request project foundation'));
    assert.equal(first[kind].length, 1);

    const unverified = setup(t, { config: { enforcement } });
    editForm(unverified);
    assertReported(check(unverified), kind, FORM, 'verified', 'out of date', uxCommand('status checkout'));
  }
});

test('a changed UI file that no evidence names is not covered, although the feature is verified', (t) => {
  const project = setup(t, { prepare: (p) => p.write('src/Header.tsx', 'a\n') });
  project.write('src/Header.tsx', 'b\n');
  project.write('src/New.tsx', 'c\n');
  const result = check(project);
  for (const file of ['src/Header.tsx', 'src/New.tsx']) {
    assertReported(result, 'errors', file, 'changed but not covered by the verification',
      uxCommand(`evidence checkout engineering-tests --verdict <verdict> --source "${file}" --by <role>:<agent-id>`));
  }
  project.cover('checkout', ['src/Header.tsx', 'src/New.tsx', FORM]);
  const covered = check(project);
  assert.deepEqual(covered.errors, []);
  assertNotReported(covered, 'src/Header.tsx');
});

test('a new UI file that no component contract lists gives a warning', (t) => {
  const added = 'src/New.tsx';
  const project = setup(t);
  project.write(added, 'c\n');
  project.cover('checkout', [added, FORM]);
  const result = check(project);
  assert.deepEqual(result.errors, []);
  assertReported(result, 'warnings', added, 'in no component contract', 'PCMP', uxCommand('status checkout'));
  assert.equal(result.warnings.length, 1);

  claimByContract(project, [FORM, added]);
  project.passUpTo('verified');
  assertClean(check(project));

  // A file that only moved is not new.
  const moved = setup(t, { prepare: (p) => p.write('src/Old.tsx', 'a long enough line to be recognized\n') });
  moved.move('src/Old.tsx', 'src/Renamed.tsx');
  assertNotReported(check(moved), 'in no component contract');
});

test('a bug fix whose evidence names one of two changed files does not cover the other', (t) => {
  const project = setup(t, {
    prepare: (p) => {
      p.write('lib/A.tsx', 'a\n');
      p.write('lib/B.tsx', 'b\n');
    },
  });
  project.addPlain('fix', 'bugfix', ['lib/**']);
  project.write('lib/A.tsx', 'a2\n');
  project.write('lib/B.tsx', 'b2\n');
  project.cover('fix', ['lib/A.tsx']);
  const result = check(project);
  assertReported(result, 'errors', 'lib/B.tsx', 'not covered');
  assertNotReported(result, 'lib/A.tsx');
});

test('failed or outdated evidence does not cover a file, a waiver or exception of verified does', (t) => {
  const prepare = (p) => {
    p.addPlain('fix', 'bugfix', ['lib/**']);
    p.write('lib/A.tsx', 'a\n');
    p.cover('fix', ['lib/A.tsx']);
  };
  const stale = setup(t, { prepare });
  stale.write('lib/A.tsx', 'a2\n');
  assertReported(check(stale), 'errors', 'lib/A.tsx', 'fix');

  const failed = setup(t, { prepare });
  failed.write('lib/A.tsx', 'a2\n');
  failed.cover('fix', ['lib/A.tsx']);
  failed.prove('engineering-tests', { verdict: 'fail', covers: {}, sources: {} }, 'fix');
  assertReported(check(failed), 'errors', 'lib/A.tsx', 'fix');

  const waived = setup(t, { prepare });
  waived.write('lib/A.tsx', 'a2\n');
  waived.write(`${waived.dir}/handoff.json`, waived.readText(`${waived.dir}/handoff.json`));
  waived.addFeature('urgent', 'emergency');
  waived.edit('feature.json', (data) => { data.sources = ['lib/**']; }, 'urgent');
  waived.edit('feature.json', (data) => { data.sources = []; }, 'fix');
  waived.decide('urgent', 'verified', { decision: 'exception', reason: 'outage', expires: '2099-01-01T00:00:00Z', covers: {} });
  assertNotReported(check(waived), 'lib/A.tsx');

  const signed = setup(t, { prepare: (p) => p.write('src/Header.tsx', 'a\n') });
  signed.write('src/Header.tsx', 'b\n');
  editForm(signed);
  signed.decide('checkout', 'verified', {
    decision: 'waive', reason: 'later', expires: '2099-01-01T00:00:00Z', covers: coversFor(signed.root, 'checkout', 'verified'),
  });
  const result = check(signed);
  assertNotReported(result, FORM);
  assertReported(result, 'errors', 'src/Header.tsx', 'not covered');
});
