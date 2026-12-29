'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { classify, openIssues } = require('../scripts/lib/mapping.cjs');
const { makeNode, nodesFile } = require('./helpers.cjs');
const {
  DOCS, FORM, NEW_PAGE, BUTTON, OTHER, setup, setupTwo, check, assertReported, reverify, rewrite, rewriteButton,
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

// ---- A redesign that lives in a folder of its own, as playbooks/redesign.md describes

/** On main: checkout is verified with two screens. The redesign of the form has passed its handoff. */
function startRedesign(t) {
  const project = setup(t, {
    prepare: (p) => {
      p.write(OTHER, 'x\n');
      p.addNodes('requirements.json', [makeNode('REQ-refund-aaaa')]);
      p.edit('screens.json', ({ nodes }) => {
        const { states } = nodes.find(({ id }) => id === 'SCR-pay-aaaa');
        nodes.push({ ...makeNode('SCR-refund-aaaa', ['REQ-refund-aaaa']), states });
      });
      p.addNodes('design.json', [makeNode('CMP-refund-aaaa', ['SCR-refund-aaaa'])]);
      p.addNodes('handoff.json', [
        makeNode('AC-refund-aaaa', ['REQ-refund-aaaa', 'SCR-refund-aaaa']), makeNode('PCMP-refund-aaaa', ['CMP-refund-aaaa'], { files: [OTHER] }),
      ]);
      p.passUpTo('verified');
    },
  });
  project.addFeature('new-form', 'redesign');
  claimBySources(project, [FORM], 'new-form');
  project.passUpTo('handoff', 'new-form');
  return project;
}

test('the code of a redesign is refused as long as the old feature claims it', (t) => {
  const project = startRedesign(t);
  rewrite(project);
  reverify(project, 'new-form');
  assertReported(check(project), 'errors', FORM, 'The feature checkout is not verified');
  // The contract of the old feature claims the file too.
  claimBySources(project, [OTHER]);
  assertReported(check(project), 'errors', FORM, 'The feature checkout is not verified');
});

test('an old feature that keeps a screen gives up the others with one signature', (t) => {
  const project = startRedesign(t);
  for (const id of ['AC-pay-aaaa', 'PCMP-payform-aaaa']) project.removeNode('handoff.json', id);
  claimBySources(project, [OTHER]);
  project.editNode('requirements.json', 'REQ-pay-aaaa', { outOfScope: true });
  project.decide('checkout', 'structure');
  project.decide('checkout', 'handoff', { approver: { type: 'agent', id: 'agent:lead', assurance: 'none' } });
  rewrite(project);
  reverify(project, 'new-form');
  reverify(project);
  for (const slug of ['checkout', 'new-form']) assert.equal(deriveFeature(project.root, slug).checkpoints.verified.status, 'passed', slug);
  const result = check(project);
  assert.deepEqual(result.errors, []);
  assertReported(result, 'warnings', FORM, 'moved from the feature checkout to new-form');
});

test('an old feature of which nothing is left goes with its folder', (t) => {
  const project = startRedesign(t);
  claimByContract(project, [FORM, OTHER], 'new-form');
  project.decide('new-form', 'handoff');
  project.remove(project.dir);
  rewrite(project);
  project.write(OTHER, 'new\n');
  reverify(project, 'new-form');
  const result = check(project);
  assert.deepEqual(result.errors, []);
  assertReported(result, 'warnings', 'the feature checkout is retired');
});

test('a critical finding of the old feature goes on in the audit, and holds up neither the redesign nor the rest', (t) => {
  const project = startRedesign(t);
  project.find();
  const blocked = () => openIssues(project.root, classify(project.root, path.join(project.root, FORM)));
  assert.match(blocked()[0].message, /The feature checkout is not ready for code.*Critical finding/);
  project.addPlain('look', 'audit', []);
  project.write(`${DOCS}/features/look/screens.json`, nodesFile(makeNode('SCR-old-aaaa')));
  project.find({ nodes: ['SCR-old-aaaa'] }, 'look');
  claimByContract(project, [FORM, OTHER], 'new-form');
  project.decide('new-form', 'handoff');
  project.remove(project.dir);
  assert.deepEqual(blocked(), []);
  rewrite(project);
  reverify(project, 'new-form');
  assert.deepEqual(check(project).errors, []);
  assert.equal(fs.readdirSync(path.join(project.root, DOCS, 'features/look/findings')).length, 1);
});
