'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeNode } = require('./helpers.cjs');
const {
  FORM, NEW_PAGE, BUTTON, OTHER, setup, setupTwo, check, assertReported, reverify, rewrite, rewriteButton,
  claimBySources, claimByContract,
} = require('./check-helpers.cjs');

// ---- who may take over a file that lost its claim

const WAS = 'was part of the feature checkout, which this change takes away from it';
const WAS_SHARED = 'was part of the shared component PCMP-button-aaaa, which this change takes away from it';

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
