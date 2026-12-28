'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runCheck } = require('../scripts/lib/check.cjs');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { makeFeature, makeNode, nodesFile } = require('./helpers.cjs');
const {
  DOCS, UI, FORM, NEW_PAGE, git, commit, startRepository, extend, setup, check, merge, assertClean,
  assertReported, assertNotReported, editForm, reverify,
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

test('a repair may move an approved artifact that stays as it is, and edit what was never approved', (t) => {
  const project = setupRepair(t, 'refactor', { prepare: (p) => p.write(`${p.dir}/notes.json`, nodesFile(makeNode('FLOW-n-aaaa'))) });
  project.move(`${project.dir}/screens.json`, `${project.dir}/pages.json`);
  project.write(`${project.dir}/notes.json`, nodesFile(makeNode('FLOW-n-aaaa', [], { states: ['x'] })));
  project.write('README.md', 'x\n');
  assertNotReported(check(project), 'changeType');
});

test('a repair may rename a file that no designed work claims', (t) => {
  const project = setup(t, { prepare: (p) => p.write('lib/Old.tsx', 'export const Old = 1;\n') });
  project.addPlain('tidy', 'refactor', ['lib/**']);
  project.move('lib/Old.tsx', 'lib/New.tsx');
  project.cover('tidy', ['lib/New.tsx']);
  assertNotReported(check(project), 'changeType');
});

test('a renamed component is not an edit, also before its handoff is approved again', (t) => {
  const moved = 'src/pay/PayForm.tsx';
  const project = setupRepair(t, 'refactor', { config: { enforcement: 'warn' } });
  project.move(FORM, moved);
  project.editNode('handoff.json', 'PCMP-payform-aaaa', { files: [moved] });
  const result = check(project);
  assert.deepEqual(result.errors, []);
  assertReported(result, 'warnings', moved, 'not ready for code');
});

test('a node that had changed before the branch started is no approved node', (t) => {
  const edit = (project, states) => project.editNode('screens.json', 'SCR-pay-aaaa', { states });
  const project = setupRepair(t, 'bugfix', { prepare: (p) => edit(p, ['empty']) });
  edit(project, ['error']);
  assertNotReported(check(project), 'changeType');
});

test('a node that was replaced long ago is not blamed on later repairs', (t) => {
  const project = setup(t, {
    prepare: (p) => {
      p.decide('checkout', 'structure', { covers: { 'SCR-gone-aaaa': { own: 'x', deps: {} } } });
      p.decide('checkout', 'structure');
    },
  });
  project.addPlain('fix', 'bugfix', []);
  project.write(`${project.dir}/copy.md`, 'x\n');
  assertNotReported(check(project), 'changeType');
});

test('a refactor may rename a component', (t) => {
  const moved = 'src/pay/PayForm.tsx';
  const rename = (project) => {
    project.move(FORM, moved);
    project.editNode('handoff.json', 'PCMP-payform-aaaa', { files: [moved] });
    project.decide('checkout', 'handoff');
    reverify(project);
  };
  const project = setupRepair(t, 'refactor', { config: { enforcement: 'warn', ui: { unknown: 'block' } } });
  rename(project);
  project.cover('fix', [moved]);
  assertClean(check(project));

  const changed = setupRepair(t, 'refactor');
  rename(changed);
  changed.editNode('handoff.json', 'PCMP-payform-aaaa', { variants: ['wide'] });
  assertReported(check(changed), 'errors', 'PCMP-payform-aaaa', 'changeType');
});

// ---- enforcement off

test('with enforcement off only record problems and warnings about the rules are reported', (t) => {
  const config = { enforcement: 'off', ui: { unknown: 'block' }, approvals: { releaseAssurance: 'external-verified' } };
  const project = setupRepair(t, 'bugfix', { config });
  editForm(project);
  project.write('pages/About.tsx', 'x\n');
  project.editNode('screens.json', 'SCR-pay-aaaa', { states: ['empty'] });
  assertClean(check(project));
});

// ---- retiring and reverting

test('removing a whole feature retires it with a warning; removing one of its records does not', (t) => {
  const project = setup(t, { config: { enforcement: 'block', ui: { unknown: 'block' } } });
  project.remove(project.dir);
  project.remove(FORM);
  project.addPlain('fix', 'bugfix', []);
  commit(project.root);
  // Git keeps no folders, but an empty one can stay behind where the check runs.
  fs.mkdirSync(path.join(project.root, project.dir, 'evidence'), { recursive: true });
  const result = runCheck(project.root, { base: 'main', approvers: [] });
  assert.deepEqual(result.errors, []);
  assertReported(result, 'warnings', 'checkout', 'retired');

  const partly = setup(t);
  partly.remove(`${partly.dir}/evidence`);
  assertReported(check(partly), 'errors', 'never changed');
});

/** Restores everything that the last commit changed, except the records it added. */
function revertKeepingRecords(project) {
  const added = git(project.root, 'diff', '--name-only', '--diff-filter=A', 'HEAD^', 'HEAD').split('\n')
    .filter((file) => /\/(decisions|evidence|findings)\//.test(file))
    .map((file) => [file, project.readText(file)]);
  git(project.root, 'revert', '--no-commit', 'HEAD');
  for (const [file, content] of added) project.write(file, content);
}

test('a change to approved code can be reverted while its records stay', (t) => {
  const project = setup(t);
  editForm(project);
  reverify(project);
  merge(project);
  revertKeepingRecords(project);
  assertClean(check(project));
});

// ---- one normal life under block

test('a project lives under block: feature, backend, bug fix, refactor, revert, each with a failing twin', (t) => {
  const config = { enforcement: 'block', ui: { unknown: 'block' } };
  const project = extend(makeFeature());
  t.after(project.cleanup);
  project.configure(config);
  for (const rel of [FORM, `${DOCS}/project`, `${DOCS}/features`, 'prototype']) project.move(rel, `.later/${rel}`);
  project.write('.gitignore', '.later/\n');
  startRepository(project.root);
  const step = (name, good, spoil) => {
    good();
    const result = check(project);
    assert.deepEqual([result.errors, name], [[], name]);
    git(project.root, 'branch', '-qf', 'twin', 'HEAD');
    spoil();
    assert.equal(check(project).ok, false, `the failing twin of "${name}" passed`);
    git(project.root, 'reset', '-q', '--hard', 'twin');
    git(project.root, 'clean', '-qfd');
    merge(project);
  };

  step('design approved and built in one pull request', () => {
    for (const rel of [FORM, `${DOCS}/project`, `${DOCS}/features`, 'prototype']) project.move(`.later/${rel}`, rel);
    project.passUpTo('verified');
  }, () => project.write('src/Extra.tsx', 'x\n'));

  step('a backend-only change', () => project.write('src/api/orders.ts', 'export const orders = [];\n'),
    () => project.write('pages/Loose.tsx', 'x\n'));

  step('a bug fix with its evidence', () => {
    project.addPlain('fix', 'bugfix');
    editForm(project, '<form>fixed</form>');
    reverify(project);
    for (const name of ['engineering-tests', 'ux-verification']) project.cover('fix', [FORM], name);
  }, () => {
    project.write(NEW_PAGE, 'x\n');
    project.cover('checkout', [FORM, NEW_PAGE]);
  });

  const moved = 'src/pay/PayForm.tsx';
  step('a refactor with a rename', () => {
    project.remove(`${DOCS}/features/fix`);
    project.addPlain('tidy', 'refactor');
    project.move(FORM, moved);
    project.editNode('handoff.json', 'PCMP-payform-aaaa', { files: [moved] });
    project.decide('checkout', 'handoff');
    reverify(project);
    for (const name of ['engineering-tests', 'ux-verification']) project.cover('tidy', [moved], name);
  }, () => project.editNode('screens.json', 'SCR-pay-aaaa', { states: ['empty'] }));

  step('a revert of the refactor', () => {
    revertKeepingRecords(project);
    project.remove(`${DOCS}/features/tidy`);
  }, () => editForm(project, '<form>unchecked</form>'));
});
