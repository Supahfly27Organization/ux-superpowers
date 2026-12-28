'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeNode } = require('./helpers.cjs');
const {
  DOCS, FORM, NEW_PAGE, BUTTON, setup, check, assertReported, assertNotReported, editForm, reverify,
} = require('./check-helpers.cjs');

// ---- who may take over a file that lost its claim

const WAS = 'was part of the feature checkout, which this change takes away from it';
const WAS_SHARED = 'was part of the shared component PCMP-button-aaaa, which this change takes away from it';
const OTHER = 'src/Other.tsx';
const rewrite = (project) => editForm(project, '<form>new</form>');
const rewriteButton = (project) => project.write(BUTTON, 'export const Button = () => <button />;\n');
const claimBySources = (project, sources, slug) => project.edit('feature.json', (data) => { data.sources = sources; }, slug);
const claimByContract = (project, files, slug) => project.editNode('handoff.json', 'PCMP-payform-aaaa', { files }, slug);

/**
 * On main: checkout claims the form by its contract alone, and the verified feature refund has
 * nothing to do with it, unless `sources` says so.
 */
const setupTwo = (t, sources = [NEW_PAGE]) => setup(t, {
  prepare: (p) => {
    p.write(OTHER, 'x\n');
    p.write(NEW_PAGE, 'x\n');
    claimBySources(p, []);
    p.addFeature('refund');
    claimBySources(p, sources, 'refund');
    claimByContract(p, [NEW_PAGE], 'refund');
    p.passUpTo('verified', 'refund');
  },
});

const setupShared = (t) => setup(t, { prepare: (p) => p.addSharedButton() });

/** The contract of checkout lists another file from now on, and a person has approved that. */
const releaseForm = (project) => {
  claimByContract(project, [OTHER]);
  project.decide('checkout', 'handoff');
};

test('an unrelated feature takes no file over by adding it to its sources', (t) => {
  const project = setupTwo(t);
  project.remove(project.dir);
  rewrite(project);
  claimBySources(project, [NEW_PAGE, FORM], 'refund');
  project.cover('refund', [FORM]);
  assertReported(check(project), 'errors', FORM, WAS);
});

test('a feature with broad sources takes over no file that another contract drops', (t) => {
  const project = setupTwo(t, ['src/**']);
  claimByContract(project, [OTHER]);
  rewrite(project);
  project.cover('refund', [FORM]);
  assertReported(check(project), 'errors', FORM, WAS);
});

test('a feature with broad sources takes over no file of a removed shared component', (t) => {
  const project = setupShared(t);
  project.removeNode('components.json', 'PCMP-button-aaaa', 'project');
  rewriteButton(project);
  project.cover('checkout', [BUTTON]);
  assertReported(check(project), 'errors', BUTTON, WAS_SHARED);
});

test('an approved contract takes a file over, and a warning says from whom', (t) => {
  const moved = 'src/pay/Form.tsx';
  const cases = {
    'a new feature': [setupTwo, `${FORM}: moved from the feature checkout to billing`, (p) => {
      releaseForm(p);
      rewrite(p);
      p.addFeature('billing');
      p.passUpTo('verified', 'billing');
    }],
    'a renamed feature': [setup, `${FORM}: moved from the feature checkout to payments`, (p) => {
      p.remove(p.dir);
      rewrite(p);
      p.addFeature('payments');
      p.passUpTo('verified', 'payments');
    }],
    'a file that moves together with its contract to another feature': [
      setup, `${moved}: moved from the feature checkout to payments`, (p) => {
        p.remove(p.dir);
        p.move(FORM, moved);
        p.addFeature('payments');
        claimByContract(p, [moved], 'payments');
        p.passUpTo('verified', 'payments');
      }],
    'an old feature with a new handoff and all checks': [setupTwo, `${FORM}: moved from the feature checkout to refund`, (p) => {
      p.remove(p.dir);
      rewrite(p);
      claimByContract(p, [NEW_PAGE, FORM], 'refund');
      p.decide('refund', 'handoff');
      reverify(p, 'refund');
    }],
    'a component of the project': [setupTwo, `${FORM}: moved from the feature checkout to PCMP-pay-aaaa`, (p) => {
      releaseForm(p);
      rewrite(p);
      p.addNodes('components.json', [makeNode('PCMP-pay-aaaa', [], { files: [FORM] })], 'project');
      p.decide('project', 'foundation');
      p.cover('refund', [NEW_PAGE, FORM]);
    }],
    'a feature, from the project': [setupShared, `${BUTTON}: moved from the shared component PCMP-button-aaaa to checkout`, (p) => {
      p.removeNode('components.json', 'PCMP-button-aaaa', 'project');
      p.decide('project', 'foundation');
      rewriteButton(p);
      claimByContract(p, [FORM, BUTTON]);
      p.decide('checkout', 'handoff');
      reverify(p);
    }],
  };
  for (const [name, [start, warning, change]] of Object.entries(cases)) {
    const project = start(t);
    change(project);
    const result = check(project);
    assert.deepEqual([name, result.errors], [name, []]);
    assertReported(result, 'warnings', warning);
  }
});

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
