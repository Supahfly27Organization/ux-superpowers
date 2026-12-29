'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { coversFor } = require('../scripts/lib/derive.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { makeFeature } = require('./helpers.cjs');
const {
  NEW_PAGE, assertClean, assertNotReported, assertReported, check, claimByContract, claimBySources, merge, setup,
} = require('./check-helpers.cjs');

const PICTURE = 'e2e/pay.spec.ts-snapshots/pay-default-linux.png';
const ADDED = 'e2e/pay.spec.ts-snapshots/pay-error-linux.png';
const MESSAGE = 'no reviewer has compared';

/** What a reviewer records who compared these pictures with the prototype. */
const approve = (project, files, extra = {}, slug = 'checkout') => project.prove('ux-verification', {
  sources: Object.fromEntries(['src/PayForm.tsx', ...files].map((file) => [file, hashFile(path.join(project.root, file))])), ...extra,
}, slug);

/** On main: a verified feature whose visual test has one picture. */
const setupPicture = (t, config) => setup(t, {
  ...(config && { config }),
  prepare: (project) => {
    project.write(PICTURE, 'first');
    approve(project, [PICTURE]);
  },
});

test('a changed baseline without new evidence is an error', (t) => {
  const project = setupPicture(t);
  project.write(PICTURE, 'second');
  assertReported(check(project), 'errors', PICTURE, MESSAGE, 'ux-verification', 'checkout');
});

test('a changed baseline counts with new evidence for exactly this picture', (t) => {
  const project = setupPicture(t);
  project.write(PICTURE, 'second');
  approve(project, [PICTURE]);
  assertClean(check(project));
  project.write(PICTURE, 'third');
  assertReported(check(project), 'errors', PICTURE, MESSAGE);
});

test('evidence that is no pass, or of another check, does not approve a picture', (t) => {
  const project = setupPicture(t);
  project.write(PICTURE, 'second');
  approve(project, [PICTURE], { verdict: 'fail' });
  project.prove('frontend-review', { sources: { [PICTURE]: hashFile(path.join(project.root, PICTURE)) } });
  assertReported(check(project), 'errors', PICTURE, MESSAGE);
});

test('evidence that was recorded against another prototype does not approve a picture', (t) => {
  const project = setupPicture(t);
  project.write(PICTURE, 'second');
  approve(project, [PICTURE]);
  project.write('prototype/pay.html', '<form>another design</form>\n');
  assertReported(check(project), 'errors', PICTURE, MESSAGE, 'approved prototype');
});

test('a new picture beside approved ones needs evidence too', (t) => {
  const project = setupPicture(t);
  project.write(ADDED, 'new');
  assertReported(check(project), 'errors', ADDED, MESSAGE);
  approve(project, [PICTURE, ADDED]);
  assertClean(check(project));
});

test('pictures that no designed feature has recorded or claims are not looked at', (t) => {
  const project = setup(t);
  project.write('e2e/legacy.spec.ts-snapshots/home.png', 'picture');
  project.write('docs/photo.png', 'picture');
  assertNotReported(check(project), 'png');
});

test('a removed picture is not reported', (t) => {
  const project = setupPicture(t);
  project.remove(PICTURE);
  assertNotReported(check(project), MESSAGE);
});

test('a bug fix that changes a picture needs the evidence of the feature that has the prototype', (t) => {
  const project = setupPicture(t);
  project.addPlain('fix-pay', 'bugfix', ['src/PayForm.tsx']);
  project.write(PICTURE, 'second');
  approve(project, [PICTURE], { covers: {} }, 'fix-pay');
  assertReported(check(project), 'errors', PICTURE, MESSAGE, 'checkout');
  approve(project, [PICTURE]);
  assertNotReported(check(project), MESSAGE);
});

test('the check stays silent where nothing is enforced', (t) => {
  const project = setupPicture(t, { enforcement: 'off' });
  project.write(PICTURE, 'second');
  assertNotReported(check(project), MESSAGE);
});

// ---- ways past the check

test('a pass does not count after a later result that is none', (t) => {
  for (const enforcement of ['warn', 'block']) {
    const project = setupPicture(t, { enforcement });
    project.write(PICTURE, 'second');
    approve(project, [PICTURE]);
    approve(project, [PICTURE], { verdict: 'fail' });
    assertReported(check(project), 'errors', PICTURE, MESSAGE);
    approve(project, [PICTURE]);
    assertNotReported(check(project), MESSAGE);
  }
});

const RENAMED = 'e2e/payment.spec.ts-snapshots/pay-default-linux.png';

test('pictures of a renamed test file still belong to the feature that recorded them', (t) => {
  const project = setupPicture(t);
  project.remove(PICTURE);
  project.write(RENAMED, 'other');
  assertReported(check(project), 'errors', RENAMED, MESSAGE, 'checkout');
  approve(project, [RENAMED]);
  assertNotReported(check(project), MESSAGE);
});

test('pictures of a renamed test file are found under new names too', (t) => {
  const test = 'e2e/pay.spec.ts';
  const project = setup(t, {
    prepare: (p) => {
      p.write(test, 'test("pays", () => {});\n');
      p.write(PICTURE, 'first');
      approve(p, [PICTURE]);
    },
  });
  project.move(test, 'e2e/payment.spec.ts');
  project.remove(PICTURE);
  project.write('e2e/payment.spec.ts-snapshots/total.png', 'other');
  assertReported(check(project), 'errors', 'total.png', MESSAGE, 'checkout');
});

test('a picture that only moved is still the one that a reviewer compared', (t) => {
  const project = setupPicture(t);
  project.move(PICTURE, RENAMED);
  assertNotReported(check(project), MESSAGE);
});

test('a picture that takes the name of another state has to be compared again', (t) => {
  const project = setupPicture(t);
  project.move(PICTURE, ADDED);
  assertReported(check(project), 'errors', ADDED, MESSAGE);
});

test('a picture of nobody that comes while an approved one goes is a warning', (t) => {
  const project = setupPicture(t);
  project.remove(PICTURE);
  project.write('e2e/legacy.spec.ts-snapshots/home.png', 'picture');
  const result = check(project);
  assertReported(result, 'warnings', 'home.png', MESSAGE, 'checkout');
  assert.deepEqual(result.errors, []);
});

/** On main: checkout with its picture, and refund, which is verified too and has nothing to do with it. */
const setupRefund = (t) => setup(t, {
  prepare: (project) => {
    project.write(PICTURE, 'first');
    approve(project, [PICTURE]);
    project.write(NEW_PAGE, 'x\n');
    project.addFeature('refund');
    claimBySources(project, [NEW_PAGE], 'refund');
    claimByContract(project, [NEW_PAGE], 'refund');
    project.passUpTo('verified', 'refund');
  },
});
const approveAsRefund = (project, file) => project.prove('ux-verification', {
  sources: Object.fromEntries([NEW_PAGE, file].map((one) => [one, hashFile(path.join(project.root, one))])),
}, 'refund');

test('a picture is approved only by the feature that recorded it before', (t) => {
  const project = setupRefund(t);
  project.write(PICTURE, 'second');
  approveAsRefund(project, PICTURE);
  assertReported(check(project), 'errors', PICTURE, MESSAGE, 'checkout');
  approve(project, [PICTURE]);
  assertClean(check(project));
});

test('a new picture that another feature recorded is its own, also with the name of one that goes', (t) => {
  const project = setupRefund(t);
  const own = 'e2e/refund.spec.ts-snapshots/pay-default-linux.png';
  project.remove(PICTURE);
  project.write(own, 'refund');
  approveAsRefund(project, own);
  assertNotReported(check(project), MESSAGE);
});

test('a waiver does not approve a picture', (t) => {
  const project = setupPicture(t);
  project.write(PICTURE, 'second');
  project.decide('checkout', 'verified', {
    decision: 'waive', reason: 'later', expires: '2099-01-01T00:00:00Z', covers: coversFor(project.root, 'checkout', 'verified'),
  });
  assertReported(check(project), 'errors', PICTURE, MESSAGE);
});

test('a prototype that is a document has to be the one that was compared', (t) => {
  const project = setupPicture(t);
  const file = `${project.dir}/prototype.md`;
  project.write(file, '# First design\n');
  project.edit('feature.json', (data) => { data.documents.push({ id: 'DOC-proto-aaaa', kind: 'prototype', path: file, deps: [] }); });
  project.write(PICTURE, 'second');
  approve(project, [PICTURE]);
  project.write(file, '# Another design\n');
  project.decide('checkout', 'structure');
  for (const name of ['ux-critique', 'accessibility-design']) project.prove(name);
  project.decide('checkout', 'design');
  assertReported(check(project), 'errors', PICTURE, MESSAGE);
  approve(project, [PICTURE]);
  assertNotReported(check(project), MESSAGE);
});

// ---- before and after the first verification

/** On main: a feature whose handoff has passed and that claims its tests. Nobody has verified it. */
const setupUnverified = (t, enforcement, prepare = () => {}) => setup(t, {
  make: makeFeature,
  config: { enforcement },
  prepare: (project) => {
    claimBySources(project, ['src/**', 'e2e/**']);
    project.passUpTo('handoff');
    prepare(project);
  },
});

test('a picture of a feature that was never verified is a warning', (t) => {
  for (const enforcement of ['warn', 'block']) {
    const project = setupUnverified(t, enforcement);
    project.write(PICTURE, 'first');
    const result = check(project);
    assertReported(result, 'warnings', PICTURE, MESSAGE, 'ux-verification', '--source');
    assert.deepEqual(result.errors, []);
    // A result that is no pass is no verification yet.
    approve(project, [PICTURE], { verdict: 'fail' });
    assert.deepEqual(check(project).errors, []);
  }
});

test('an approved picture that changes is an error, although the change makes its only evidence out of date', (t) => {
  for (const enforcement of ['warn', 'block']) {
    const project = setupUnverified(t, enforcement, (p) => {
      p.write(PICTURE, 'first');
      for (const name of ['engineering-tests', 'frontend-review']) p.prove(name);
      approve(p, [PICTURE]);
    });
    project.write(PICTURE, 'second');
    assertReported(check(project), 'errors', PICTURE, MESSAGE);
  }
});

test('a new design does not turn the error off for a feature that was verified before', (t) => {
  const project = setupPicture(t, { enforcement: 'warn' });
  project.write('prototype/pay.html', '<form>another design</form>\n');
  for (const name of ['ux-critique', 'accessibility-design']) project.prove(name);
  project.decide('checkout', 'design');
  project.write(PICTURE, 'second');
  assertReported(check(project), 'errors', PICTURE, MESSAGE);
});

test('a pass that is added names every picture that the feature claims', (t) => {
  const project = setupUnverified(t, 'warn', (p) => p.write(PICTURE, 'first'));
  assertNotReported(check(project), PICTURE);
  approve(project, []);
  const result = check(project);
  assertReported(result, 'warnings', PICTURE, MESSAGE, 'checkout', '--source');
  assert.deepEqual(result.errors, []);
  approve(project, [PICTURE]);
  assertNotReported(check(project), PICTURE);
  // Once merged, nobody is reminded again by a change that verifies nothing.
  merge(project);
  project.write('README.md', 'x\n');
  assertNotReported(check(project), PICTURE);
});
