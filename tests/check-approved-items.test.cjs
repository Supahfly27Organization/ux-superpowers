'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeNode } = require('./helpers.cjs');
const { DOCS, FORM, setup, check, assertReported, assertNotReported, rewrite } = require('./check-helpers.cjs');

const WAS = 'was part of the feature checkout';
const SCR = 'approved SCR-pay-aaaa';
const IN_NEW_PLACE = 'or have it approved in its new place';
const setType = (project, type) => project.edit('feature.json', (data) => { data.changeType = type; });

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
    assertReported(check(edited), 'errors', SCR, type, `Set changeType in ${edited.dir}/feature.json back to feature. Next`);

    const same = setup(t);
    setType(same, type);
    assertNotReported(check(same), SCR);
  }
});

// ---- approved items parked in another folder

/** Everything the screen depends on, and the screen, as they are in checkout. An edited copy with a new ID stays there. */
function parkScreen(project, folder) {
  for (const name of ['requirements.json', 'screens.json']) {
    project.write(`${folder}/${name}`, project.readText(`${project.dir}/${name}`));
  }
  project.editNode('screens.json', 'SCR-pay-aaaa', { id: 'SCR-new-aaaa', title: 'another' });
}

test('an approved node has moved away whole only to designed work that is approved', (t) => {
  // An approval in the folder of any other type is no reason either: no checkpoint of that type asks for it.
  for (const [type, isApproved] of [
    ['bugfix', true], ['audit', true], ['emergency', true], ['feature', false], ['feature', true],
  ]) {
    const project = setup(t);
    project.addPlain('fix', 'bugfix', []);
    project.addPlain('parked', type, []);
    parkScreen(project, `${DOCS}/features/parked`);
    if (isApproved) project.decide('parked', 'structure');
    const result = check(project);
    if (type === 'feature' && isApproved) assertNotReported(result, SCR);
    else {
      assertReported(result, 'errors', SCR, 'fix', `Set changeType in ${DOCS}/features/fix/feature.json to feature`);
      // Only there can an approval settle it.
      assert.equal(result.errors.some((line) => line.includes(SCR) && line.includes(IN_NEW_PLACE)), type === 'feature', type);
    }
  }
});

test('an approved node may move to the project only where the project approves it', (t) => {
  const prepare = (p) => {
    p.addNodes('design.json', [makeNode('CMP-field-aaaa', ['CMP-button-aaaa'])]);
    p.decide('checkout', 'design');
  };
  const start = (id, name) => {
    const project = setup(t, { prepare });
    project.addPlain('fix', 'refactor', []);
    const node = JSON.parse(project.readText(`${project.dir}/${name}`)).nodes.find((item) => item.id === id);
    project.removeNode(name, id);
    project.addNodes('components.json', [node], 'project');
    return project;
  };
  // Nothing in the project can approve a screen, whatever else is approved there.
  const screen = start('SCR-pay-aaaa', 'screens.json');
  screen.decide('project', 'foundation');
  const result = check(screen);
  assertReported(result, 'errors', SCR, 'fix');
  assertNotReported(result, IN_NEW_PLACE);

  const component = start('CMP-field-aaaa', 'design.json');
  assertReported(check(component), 'errors', 'approved CMP-field-aaaa', 'fix', IN_NEW_PLACE);
  component.decide('project', 'foundation');
  assertNotReported(check(component), 'CMP-field-aaaa');
});
