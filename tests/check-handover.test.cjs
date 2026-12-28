'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFeature, makeNode, nodesFile } = require('./helpers.cjs');
const {
  DOCS, FORM, BUTTON, setup, check, assertReported, assertNotReported, editForm, reverify,
} = require('./check-helpers.cjs');

const WAS = 'was part of the feature checkout';
const WAS_SHARED = 'was part of the shared component PCMP-button-aaaa, which this change takes away from it';
const SCR = 'approved SCR-pay-aaaa';
const rewrite = (project) => editForm(project, '<form>new</form>');
const rewriteButton = (project) => project.write(BUTTON, 'export const Button = () => <button />;\n');
const setType = (project, type) => project.edit('feature.json', (data) => { data.changeType = type; });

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

test('the message about a lost claim says how to hand it over', (t) => {
  const project = setup(t);
  dropClaim(project);
  rewrite(project);
  assertReported(check(project), 'errors', FORM, WAS, 'handoff has passed', 'pull request of its own');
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

// ---- a feature that stops being designed work

test('a designed feature that changes its type loses its claims', (t) => {
  for (const [type, isLost] of [['bugfix', true], ['emergency', true], ['refactor', true], ['redesign', false]]) {
    const project = setup(t);
    setType(project, type);
    rewrite(project);
    const result = check(project);
    if (isLost) assertReported(result, 'errors', FORM, WAS);
    else assertNotReported(result, WAS);
  }
});

test('the approved items of a feature that changes its type stay as they were', (t) => {
  for (const type of ['audit', 'emergency']) {
    const edited = setup(t);
    setType(edited, type);
    edited.editNode('screens.json', 'SCR-pay-aaaa', { title: 'another' });
    assertReported(check(edited), 'errors', SCR, type, 'back to feature');

    const same = setup(t);
    setType(same, type);
    assertNotReported(check(same), SCR);
  }
});

// ---- approved items moved into a repair

test('an approved node moved into the folder of a repair has not moved away whole', (t) => {
  for (const [type, isReported] of [['bugfix', true], ['feature', false]]) {
    const project = setup(t);
    const screen = JSON.parse(project.readText(`${project.dir}/screens.json`)).nodes[1];
    project.addPlain('fix', type, []);
    project.write(`${DOCS}/features/fix/screens.json`, nodesFile(screen));
    project.editNode('screens.json', 'SCR-pay-aaaa', { id: 'SCR-new-aaaa', title: 'another' });
    // A repair is judged when its folder is in the diff, which the move itself brings about.
    const result = check(project);
    if (isReported) assertReported(result, 'errors', SCR, 'fix');
    else assertNotReported(result, SCR);
  }
});

// ---- the hint that a repair can be retired

test('retiring a repair is offered only when something else still holds its files', (t) => {
  const own = 'lib/L.tsx';
  const second = 'src/S.tsx';
  for (const [name, sources, files, isOffered] of [
    ['only the repair', ['lib/**'], [own], false],
    ['one of two files is only the repair\'s', ['lib/**', 'src/S.tsx'], [own, second], false],
    ['checkout claims it too', ['src/S.tsx'], [second], true],
  ]) {
    const project = setup(t, {
      prepare: (p) => {
        p.addPlain('old', 'bugfix', sources);
        for (const file of [own, second]) p.write(file, 'a\n');
      },
    });
    for (const file of files) project.write(file, 'b\n');
    project.find({ severity: 'minor', nodes: [] }, 'old');
    const result = check(project);
    assertReported(result, 'errors', files.at(-1), 'The feature old is not verified');
    assert.equal(result.errors.join('\n').includes('retire'), isOffered, `${name}:\n${result.errors.join('\n')}`);
  }
});
