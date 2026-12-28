'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runCheck } = require('../scripts/lib/check.cjs');
const { makeFeature } = require('./helpers.cjs');
const {
  DOCS, FORM, NEW_PAGE, git, commit, startRepository, extend, setup, check, merge, assertClean, assertReported,
  editForm, reverify,
} = require('./check-helpers.cjs');

// ---- retiring, reverting and a life under block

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
