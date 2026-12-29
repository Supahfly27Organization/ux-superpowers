'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { coversFor } = require('../scripts/lib/derive.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { makeFeature } = require('./helpers.cjs');
const {
  FORM, NEW_PAGE, assertClean, assertNotReported, assertReported, check, claimByContract, claimBySources, merge, setup,
} = require('./check-helpers.cjs');

const PICTURE = 'e2e/pay.spec.ts-snapshots/pay-default-linux.png';
const ADDED = 'e2e/pay.spec.ts-snapshots/pay-error-linux.png';
const MESSAGE = 'no reviewer has compared';

/** What a reviewer records who compared these pictures with the prototype. */
const approve = (project, files, extra = {}, slug = 'checkout') => project.prove('ux-verification', {
  sources: Object.fromEntries(['src/PayForm.tsx', ...files].map((file) => [file, hashFile(path.join(project.root, file))])), ...extra,
}, slug);

/** On main: a verified feature whose visual test has one picture. */
const setupPicture = (t, config, content = 'first') => setup(t, {
  ...(config && { config }),
  prepare: (project) => {
    project.write(PICTURE, content);
    project.write('e2e/pay.spec.ts', 'test\n');
    approve(project, [PICTURE, 'e2e/pay.spec.ts']);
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

/**
 * On main: checkout with its picture. In the change: a redesign in a folder of its own, with another prototype, that takes over the form.
 * `last` is its last checkpoint that passes.
 */
function setupRedesign(t, enforcement, { last = 'handoff', files = [FORM], content } = {}) {
  const project = setupPicture(t, { enforcement }, content);
  project.addFeature('pay-new', 'redesign');
  claimBySources(project, ['src/**', 'e2e/**'], 'pay-new');
  project.write('prototype/new.html', '<form>new look</form>\n');
  project.editNode('design.json', 'PROTO-pay-aaaa', { files: ['prototype/new.html'] }, 'pay-new');
  claimByContract(project, files, 'pay-new');
  for (const file of files) project.write(file, 'new look\n');
  project.write(PICTURE, 'new look');
  project.passUpTo(last, 'pay-new');
  for (const name of ['engineering-tests', 'frontend-review']) project.prove(name, {}, 'pay-new');
  return project;
}
const approveAsRedesign = (project, files, extra) => approve(project, files, extra, 'pay-new');

test('a signed redesign whose contract lists the same component approves the picture, beside the old feature', (t) => {
  for (const enforcement of ['warn', 'block']) {
    const project = setupRedesign(t, enforcement);
    approveAsRedesign(project, [PICTURE]);
    const result = check(project);
    assertNotReported(result, MESSAGE);
    // What is left is about the code that the old feature claims too.
    if (enforcement === 'warn') assert.deepEqual(result.errors, []);
    approveAsRedesign(project, [PICTURE], { verdict: 'fail' });
    assertReported(check(project), 'errors', PICTURE, MESSAGE, 'pay-new');
  }
});

test('a redesign whose evidence does not name the picture, or covers another prototype, does not approve it', (t) => {
  const project = setupRedesign(t, 'warn');
  approveAsRedesign(project, []);
  assertReported(check(project), 'errors', PICTURE, MESSAGE, 'Run ux-verification for pay-new');
  approveAsRedesign(project, [PICTURE], { covers: { 'PROTO-pay-aaaa': 'sha256:other' } });
  assertReported(check(project), 'errors', PICTURE, MESSAGE, 'Run ux-verification for pay-new');
});

test('a redesign that nobody signed does not approve a picture', (t) => {
  const project = setupRedesign(t, 'warn', { last: 'design' });
  approveAsRedesign(project, [PICTURE]);
  assertReported(check(project), 'errors', PICTURE, MESSAGE, 'Run ux-verification for checkout');
});

test('sources, a test file or a component of its own do not make a redesign the owner of a picture', (t) => {
  for (const files of [[NEW_PAGE], ['e2e/pay.spec.ts']]) {
    const project = setupRedesign(t, 'warn', { files });
    // The old evidence named the test too.
    approveAsRedesign(project, [PICTURE, ...files]);
    assertReported(check(project), 'errors', PICTURE, MESSAGE, 'Run ux-verification for checkout');
  }
});

test('a redesign may move the picture along with a new test file', (t) => {
  // Git has to see that the picture moved, so most of it stays.
  const content = Array.from({ length: 40 }, (_, i) => `line ${i}\n`).join('');
  const project = setupRedesign(t, 'warn', { content });
  project.remove(PICTURE);
  project.write(RENAMED, `${content}new look\n`);
  assertReported(check(project), 'errors', RENAMED, MESSAGE, 'Run ux-verification for pay-new');
  approveAsRedesign(project, [RENAMED]);
  assertNotReported(check(project), MESSAGE);
});

test('a new picture that another feature recorded is its own, also with the name of one that goes', (t) => {
  const project = setupRefund(t);
  const own = 'e2e/refund.spec.ts-snapshots/pay-default-linux.png';
  project.remove(PICTURE);
  project.write(own, 'refund');
  approveAsRefund(project, own);
  assertNotReported(check(project), MESSAGE);
});

test('the message names the feature that was verified, not another one that only claims the picture', (t) => {
  const project = setupPicture(t);
  project.addFeature('basket');
  claimBySources(project, ['e2e/**'], 'basket');
  project.write(ADDED, 'new');
  assertReported(check(project), 'errors', ADDED, MESSAGE, 'Run ux-verification for checkout');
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
