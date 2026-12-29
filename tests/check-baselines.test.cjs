'use strict';

const test = require('node:test');
const path = require('node:path');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { assertClean, assertNotReported, assertReported, check, setup } = require('./check-helpers.cjs');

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
