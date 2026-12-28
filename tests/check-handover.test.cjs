'use strict';

const test = require('node:test');
const { makeFeature, makeNode } = require('./helpers.cjs');
const {
  FORM, BUTTON, setup, check, assertReported, assertNotReported, reverify, rewrite, rewriteButton,
} = require('./check-helpers.cjs');

const WAS = 'was part of the feature checkout';
const WAS_SHARED = 'was part of the shared component PCMP-button-aaaa, which this change takes away from it';

/** checkout no longer claims the form, neither by its sources nor by its contract. */
const dropClaim = (project) => {
  project.editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['src/Other.tsx'] });
  project.write('src/Other.tsx', 'x\n');
  project.edit('feature.json', (data) => { data.sources = []; });
};

// ---- handing a claim over

test('a designed feature whose handoff has passed may take a file over', (t) => {
  for (const isApproved of [true, false]) {
    const project = setup(t);
    dropClaim(project);
    project.addFeature('billing');
    rewrite(project);
    if (isApproved) {
      project.passUpTo('verified', 'billing');
      reverify(project, 'billing');
    }
    const result = check(project);
    if (isApproved) assertNotReported(result, WAS);
    else assertReported(result, 'errors', FORM, WAS);
  }
});

test('a feature or component without an approval has no claim to lose', (t) => {
  const draft = setup(t, { make: makeFeature });
  dropClaim(draft);
  rewrite(draft);
  assertNotReported(check(draft), WAS);

  const prepare = (p) => {
    p.write(BUTTON, 'export const Button = () => null;\n');
    p.addNodes('components.json', [makeNode('PCMP-button-aaaa', ['CMP-button-aaaa'], { files: [BUTTON] })], 'project');
    p.edit('feature.json', (data) => { data.sources = []; });
  };
  const component = setup(t, { prepare });
  component.removeNode('components.json', 'PCMP-button-aaaa', 'project');
  rewriteButton(component);
  assertNotReported(check(component), 'was part of');
});

// ---- shared components

const setupShared = (t) => setup(t, {
  prepare: (p) => {
    p.edit('feature.json', (data) => { data.sources = []; });
    p.addSharedButton();
  },
});

test('a file may not leave its approved shared component as it changes', (t) => {
  const removals = [
    (p) => p.removeNode('components.json', 'PCMP-button-aaaa', 'project'),
    (p) => p.editNode('components.json', 'PCMP-button-aaaa', { files: ['src/ui/Other.tsx'] }, 'project'),
    (p) => p.move(BUTTON, 'src/ui/Knob.tsx'),
  ];
  for (const [i, remove] of removals.entries()) {
    const project = setupShared(t);
    remove(project);
    if (i < 2) rewriteButton(project);
    const result = check(project);
    assertReported(result, 'errors', i < 2 ? BUTTON : 'src/ui/Knob.tsx', WAS_SHARED);
    assertNotReported(result, 'no feature');
  }
});

test('a shared component may go with its file, or hand it to another component', (t) => {
  const deleted = setupShared(t);
  deleted.removeNode('components.json', 'PCMP-button-aaaa', 'project');
  deleted.remove(BUTTON);
  assertNotReported(check(deleted), 'was part of');

  const replaced = setupShared(t);
  replaced.removeNode('components.json', 'PCMP-button-aaaa', 'project');
  replaced.addNodes('components.json', [makeNode('PCMP-knob-aaaa', [], { files: [BUTTON] })], 'project');
  rewriteButton(replaced);
  assertNotReported(check(replaced), 'was part of');
});
