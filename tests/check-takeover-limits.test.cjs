'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DOCS, FORM, NEW_PAGE, BUTTON, OTHER, setup, setupTwo, check, assertReported, assertNotReported, reverify, rewrite,
  rewriteButton, claimByContract,
} = require('./check-helpers.cjs');

// ---- what is no takeover

const WAS = 'was part of the feature checkout, which this change takes away from it';

const setupShared = (t) => setup(t, { prepare: (p) => p.addSharedButton() });

test('a file that stays with its feature has not been taken over', (t) => {
  const project = setup(t);
  project.move(FORM, 'src/Moved.tsx');
  claimByContract(project, ['src/Moved.tsx']);
  project.decide('checkout', 'handoff');
  reverify(project);
  const result = check(project);
  assert.deepEqual(result.errors, []);
  assertNotReported(result, 'moved from');

  const shared = setupShared(t);
  rewriteButton(shared);
  shared.cover('checkout', [FORM, BUTTON]);
  assertNotReported(check(shared), 'moved from');
});

test('a contract takes a file over only with a new handoff and the checks of its feature', (t) => {
  const start = () => {
    const project = setupTwo(t);
    project.remove(project.dir);
    rewrite(project);
    claimByContract(project, [NEW_PAGE, FORM], 'refund');
    return project;
  };
  const unapproved = start();
  reverify(unapproved, 'refund');
  const result = check(unapproved);
  assertReported(result, 'errors', FORM, WAS);
  assertNotReported(result, 'moved from');

  const unchecked = start();
  unchecked.decide('refund', 'handoff');
  unchecked.prove('engineering-tests', {}, 'refund');
  assertReported(check(unchecked), 'errors', FORM, 'The feature refund is not verified');
});

// ---- the message about a lost claim

test('the message about a lost claim names the ways that keep the file checked', (t) => {
  const project = setupTwo(t);
  claimByContract(project, [OTHER]);
  rewrite(project);
  assertReported(check(project), 'errors', FORM, WAS, 'Keep the claim of the feature',
    'in a component contract of a feature or of the project, and have its handoff or the foundation approved',
    'in a pull request of its own');
});

test('a feature that changed its type is told to change it back, and is then judged', (t) => {
  const project = setup(t);
  const setType = (type) => project.edit('feature.json', (data) => { data.changeType = type; });
  setType('bugfix');
  rewrite(project);
  const result = check(project);
  assertReported(result, 'errors', FORM, WAS, `Set changeType in ${project.dir}/feature.json back to feature`);
  assertNotReported(result, 'Keep the claim');
  // Something else holds the file, so an old repair could be retired. This one was a feature until now.
  project.addPlain('second', 'feature');
  const held = check(project);
  assertReported(held, 'errors', FORM, 'The feature checkout is not verified');
  assertNotReported(held, 'retire');
  project.remove(`${DOCS}/features/second`);

  setType('feature');
  const followed = check(project);
  assertNotReported(followed, WAS);
  assertReported(followed, 'errors', FORM, 'The feature checkout is not verified');

  // Without a readable feature.json nobody knows the type, so there is none to change back.
  const unreadable = setup(t);
  unreadable.write(`${unreadable.dir}/feature.json`, '{');
  unreadable.edit('handoff.json', (data) => { data.nodes = []; });
  rewrite(unreadable);
  const broken = check(unreadable);
  assertReported(broken, 'errors', FORM, WAS, 'Keep the claim');
  assertReported(broken, 'errors', 'feature.json', 'not valid JSON');
});
