'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { makeFeature } = require('./helpers.cjs');
const {
  UI, NEW_PAGE, setup, check, assertReported, assertNotReported,
} = require('./check-helpers.cjs');

// ---- bug fixes and refactors

/** An approved feature "checkout" on main; the change adds a repair without sources. */
function setupRepair(t, type = 'bugfix', options) {
  const project = setup(t, options);
  project.addPlain('fix', type, []);
  return project;
}

test('a bugfix or refactor that adds a UI file must correct its change type', (t) => {
  for (const type of ['bugfix', 'refactor']) {
    const project = setupRepair(t, type);
    project.write(NEW_PAGE, 'x\n');
    assertReported(check(project), 'errors', NEW_PAGE, type, 'changeType', uxCommand('status fix'));
  }
  const alone = setup(t, { make: makeFeature, changeType: 'bugfix', config: { enforcement: 'warn' } });
  alone.write(NEW_PAGE, 'x\n');
  assertReported(check(alone), 'errors', NEW_PAGE, 'bugfix', 'changeType');
});

test('a repair is not blamed for an old claim, nor for approved designed work in the same diff', (t) => {
  const old = setup(t, { prepare: (p) => p.addPlain('fix', 'bugfix', ['src/**']) });
  old.write(NEW_PAGE, 'x\n');
  assertNotReported(check(old), 'changeType');

  const project = setupRepair(t);
  project.write(NEW_PAGE, 'x\n');
  project.editNode('screens.json', 'SCR-pay-aaaa', { states: ['empty'] });
  assertReported(check(project), 'errors', 'SCR-pay-aaaa', 'changeType');
  reverifyAll(project);
  assertNotReported(check(project), 'changeType');
});

/** Approves and verifies checkout again as it is now. */
function reverifyAll(project) {
  project.passUpTo('verified');
}

test('a repair that changes, moves away or removes an approved node is blamed, wherever the node lives', (t) => {
  const screens = 'screens.json';
  const variants = [
    (p) => p.editNode(screens, 'SCR-pay-aaaa', { states: ['empty'] }),
    (p) => p.removeNode(screens, 'SCR-pay-aaaa'),
    (p) => { p.editNode(screens, 'SCR-pay-aaaa', { states: ['empty'] }); p.move(`${p.dir}/${screens}`, `${p.dir}/pages.json`); },
    (p) => p.write('prototype/pay.html', '<form>Now</form>\n'),
    (p) => p.editNode('tokens.json', 'TOK-color-aaaa', { value: 'red' }, 'project'),
    (p) => {
      p.move(`${p.dir}/brief.md`, `${p.dir}/goal.md`);
      p.write(`${p.dir}/goal.md`, '# Another goal\n');
      p.edit('feature.json', (data) => { data.documents[0].path = `${p.dir}/goal.md`; });
    },
  ];
  for (const change of variants) {
    const project = setupRepair(t);
    change(project);
    assertReported(check(project), 'errors', 'approved', 'changeType', uxCommand('status fix'));
  }
});
