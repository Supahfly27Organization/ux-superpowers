'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CI_GUIDE } = require('../scripts/lib/paths.cjs');
const { coversFor } = require('../scripts/lib/derive.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { AGENT } = require('./helpers.cjs');
const {
  FORM, BUTTON, setup, check, assertClean, assertReported, assertNotReported, editForm, reverify,
} = require('./check-helpers.cjs');

// ---- what releases or covers a file

const HEADER = 'src/Header.tsx';
const LATER = { reason: 'later', expires: '2099-01-01T00:00:00Z' };

test('a waiver of verified releases only the files that its record names', (t) => {
  const project = setup(t, { prepare: (p) => p.write(HEADER, 'a\n') });
  editForm(project);
  project.decide('checkout', 'verified', {
    decision: 'waive', ...LATER, covers: coversFor(project.root, 'checkout', 'verified'),
  });
  assertClean(check(project));
  project.write(HEADER, 'b\n');
  // A record that names the file and that no person signed changes nothing.
  project.decide('checkout', 'verified', {
    decision: 'waive', ...LATER, approver: AGENT,
    covers: { [`file:${HEADER}`]: { own: hashFile(path.join(project.root, HEADER)), deps: {} } },
  });
  const result = check(project);
  assertReported(result, 'errors', HEADER, 'not covered');
  assertNotReported(result, FORM);
});

test('a waiver of verified that was given for another type of work releases nothing', (t) => {
  for (const [changeType, isReleased] of [['redesign', false], ['feature', true]]) {
    const project = setup(t, { prepare: (p) => p.write(HEADER, 'a\n') });
    editForm(project);
    project.write(HEADER, 'b\n');
    project.decide('checkout', 'verified', { decision: 'waive', ...LATER });
    project.decide('checkout', 'verified', {
      decision: 'waive', ...LATER, changeType,
      covers: { [`file:${HEADER}`]: { own: hashFile(path.join(project.root, HEADER)), deps: {} } },
    });
    if (isReleased) assertClean(check(project));
    else assertReported(check(project), 'errors', HEADER, 'not covered');
  }
});

test('an exception releases only files that no other feature claims', (t) => {
  const prepare = (p) => {
    p.write(HEADER, 'a\n');
    p.addFeature('urgent', 'emergency');
    p.edit('feature.json', (data) => { data.sources = ['src/**', 'lib/**']; }, 'urgent');
    p.write('lib/Hot.tsx', 'a\n');
  };
  const project = setup(t, { prepare });
  project.decide('urgent', 'verified', { decision: 'exception', ...LATER, covers: {} });
  project.write('lib/Hot.tsx', 'b\n');
  assertNotReported(check(project), 'lib/Hot.tsx');
  project.write(HEADER, 'b\n');
  assertReported(check(project), 'errors', HEADER, 'not covered');
});

// ---- repairs that are finished

/** On main: a repair over src/** whose evidence went out of date when checkout was last built. */
function setupOldRepair(t) {
  return setup(t, {
    prepare: (p) => {
      p.addPlain('old', 'bugfix');
      p.write(HEADER, 'a\n');
      p.cover('old', [FORM, HEADER]);
      editForm(p, '<form>since</form>');
      reverify(p);
    },
  });
}

test('a finished repair is not judged for a file that a designed feature claims', (t) => {
  const project = setupOldRepair(t);
  editForm(project, '<form>new</form>');
  reverify(project);
  assertClean(check(project));
});

test('a repair is judged when its folder is in the diff, and the message says how to retire it', (t) => {
  const project = setupOldRepair(t);
  editForm(project, '<form>new</form>');
  reverify(project);
  project.find({ severity: 'minor', nodes: [] }, 'old');
  assertReported(check(project), 'errors', FORM, 'The feature old', 'is out of date', 'retire', 'docs/ux-superpowers/features/old/',
    `See "Bug fixes and refactors" in ${CI_GUIDE}`);
  assert.match(fs.readFileSync(CI_GUIDE, 'utf8'), /^### Bug fixes and refactors$/m);
});

test('the evidence of a finished repair can still cover a file', (t) => {
  const project = setupOldRepair(t);
  project.write(HEADER, 'b\n');
  for (const name of ['engineering-tests', 'ux-verification']) project.cover('old', [FORM, HEADER], name);
  assertNotReported(check(project), HEADER);
});

test('the evidence of an audit covers nothing', (t) => {
  const prepare = (p) => {
    p.addSharedButton();
    p.edit('feature.json', (data) => { data.sources = []; });
  };
  for (const [type, isCovered] of [['audit', false], ['bugfix', true]]) {
    const project = setup(t, { prepare });
    project.addPlain('look', type, []);
    project.write(BUTTON, 'export const Button = () => <button />;\n');
    project.cover('look', [BUTTON]);
    const result = check(project);
    if (isCovered) assertNotReported(result, BUTTON);
    else assertReported(result, 'errors', BUTTON, 'not covered');
  }
});

test('the suggested command keeps a shell away from a name with $', (t) => {
  const project = setup(t);
  project.write('src/posts.$postId.tsx', 'x\n');
  project.write('src/Plain name.tsx', 'x\n');
  const result = check(project);
  assertReported(result, 'errors', "--source 'src/posts.$postId.tsx'");
  assertReported(result, 'errors', '--source "src/Plain name.tsx"');
  assert.equal(result.ok, false);
});
