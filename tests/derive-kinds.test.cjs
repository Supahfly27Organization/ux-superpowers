'use strict';

// Navigation, wireframes, texts and the personality: who signs them and what they reopen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadFeature } = require('../scripts/lib/artifacts.cjs');
const { deriveProject } = require('../scripts/lib/derive.cjs');
const { makeNode } = require('./helpers.cjs');
const { setup, approved, statuses, has } = require('./derive-helpers.cjs');

const PERSONALITY = 'docs/ux-superpowers/project/personality.md';
const WIREFRAME = 'wireframes/pay.html';

/** A second screen, and a node with the texts of each. The prototype of the first screen shows its texts. */
function withTexts(feature) {
  feature.addNodes('screens.json', [makeNode('SCR-done-aaaa', ['FLOW-pay-aaaa', 'CMP-button-aaaa'])]);
  feature.addNodes('design.json', [
    makeNode('COPY-pay-aaaa', ['SCR-pay-aaaa'], { strings: { action: { text: 'Pay' } } }),
    makeNode('COPY-done-aaaa', ['SCR-done-aaaa'], { strings: { title: { text: 'Paid' } } }),
  ]);
  feature.editNode('design.json', 'PROTO-pay-aaaa', { deps: ['SCR-pay-aaaa', 'COPY-pay-aaaa'] });
  return feature;
}

test('changing one text reopens only the design of its screen', (t) => {
  const { passUpTo, editNode, derive, decide, prove, checkpoint } = withTexts(setup(t));
  passUpTo('verified');
  assert.equal(checkpoint('verified').status, 'passed');
  editNode('design.json', 'COPY-pay-aaaa', { strings: { action: { text: 'Pay now' } } });

  const { nodes, checkpoints } = derive();
  const reopened = Object.entries(nodes).filter(([, status]) => status !== 'approved');
  assert.deepEqual(reopened, [['PROTO-pay-aaaa', 'suspect'], ['COPY-pay-aaaa', 'changed']]);
  assert.deepEqual([checkpoints.structure.status, checkpoints.design.status], ['passed', 'stale']);

  prove('ux-critique');
  prove('accessibility-design');
  decide('checkout', 'design');
  assert.equal(checkpoint('design').status, 'passed');
});

test('the reviews of the design and the check of the built screens cover the texts', (t) => {
  const { root, passUpTo, prove, decide, checkpoint } = withTexts(setup(t));
  passUpTo('structure');
  const withoutTexts = [...loadFeature(root, 'checkout').nodes.values()].filter(({ kind }) => kind !== 'COPY');
  const covers = Object.fromEntries(withoutTexts.map(({ id, own }) => [id, own]));
  for (const check of ['ux-critique', 'accessibility-design', 'ux-verification']) prove(check, { covers });
  decide('checkout', 'design');
  const missing = [...checkpoint('design').missing, ...checkpoint('verified').missing];
  for (const check of ['ux-critique', 'accessibility-design', 'ux-verification']) {
    has(missing, new RegExp(`The ${check} evidence does not cover COPY-pay-aaaa, COPY-done-aaaa`));
  }
});

test('navigation and wireframes are signed with the structure', (t) => {
  const { addNodes, write, passUpTo, checkpoint, byStatus } = setup(t);
  write(WIREFRAME, '<p>Pay</p>\n');
  addNodes('screens.json', [
    makeNode('NAV-main-aaaa', ['SCR-pay-aaaa'], { items: [{ label: 'Pay', target: 'SCR-pay-aaaa', roles: ['buyer'] }] }),
    makeNode('WIRE-pay-aaaa', ['SCR-pay-aaaa'], { files: [WIREFRAME] }),
  ]);
  has(checkpoint('structure').missing, /NAV-main-aaaa/, /approval/);
  passUpTo('verified');
  assert.equal(checkpoint('verified').status, 'passed');

  write(WIREFRAME, '<p>Pay now</p>\n');
  assert.deepEqual(byStatus('changed'), ['WIRE-pay-aaaa']);
  assert.deepEqual([...byStatus('suspect'), ...byStatus('held'), ...byStatus('draft')], []);
  assert.equal(checkpoint('structure').status, 'stale');
});

test('the personality is signed with the foundation, and nothing asks for it', (t) => {
  const { root, write, decide, derive } = approved(t);
  assert.equal(deriveProject(root).checkpoints.foundation.status, 'passed');
  write(PERSONALITY, '# Personality\nCalm and exact\n');
  const { foundation } = deriveProject(root).checkpoints;
  assert.equal(foundation.gates.F0, false);
  has(foundation.missing, /DOC-personality-root in docs\/ux-superpowers\/project\/personality\.md/, /approval/);
  // Nothing in the feature is based on it.
  assert.equal(statuses(derive()).verified, 'passed');
  decide('project', 'foundation');
  assert.equal(deriveProject(root).checkpoints.foundation.status, 'passed');
  assert.deepEqual(derive().problems, []);
});
