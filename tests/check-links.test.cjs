'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  FORM, setup, check, assertClean, assertReported, assertNotReported, claimByContract, claimBySources, editForm, git, reverify,
} = require('./check-helpers.cjs');
const { beforeEdit, denialOf } = require('./hooks-helpers.cjs');

// ---- the hook and the check judge a file alike

const CONFIG = { enforcement: 'block', ui: { unknown: 'block' } };

/** `app` leads to `src`. Git keeps a link as one entry, which Windows does not let everybody make. */
function link(project) {
  fs.symlinkSync(path.join(project.root, 'src'), path.join(project.root, 'app'), 'junction');
  fs.appendFileSync(path.join(project.root, '.git/info/exclude'), 'app\n');
}

const prepareLinked = (claim) => (project) => {
  fs.mkdirSync(path.join(project.root, '.git/info'), { recursive: true });
  link(project);
  claim(project);
  project.passUpTo('verified');
};

test('a contract that lists its file through a linked folder claims it, in the hook and in the check', async (t) => {
  const project = setup(t, {
    config: CONFIG,
    prepare: prepareLinked((p) => {
      claimBySources(p, []);
      claimByContract(p, ['app/PayForm.tsx']);
    }),
  });
  assert.equal(git(project.root, 'ls-files', 'app'), '');
  assert.equal(await beforeEdit(project, FORM), null);
  editForm(project);
  const stale = check(project);
  assertNotReported(stale, 'belongs to no feature');
  assertReported(stale, 'errors', FORM, 'The feature checkout is not verified');
  // The evidence names the file as the contract does.
  reverify(project);
  assertClean(check(project));

  // A claim through the link can also be lost.
  claimByContract(project, [], 'checkout');
  editForm(project, '<form>new</form>');
  assertReported(check(project), 'errors', FORM, 'was part of the feature checkout');
});

test('settings and sources that name a linked folder reach the files behind it', async (t) => {
  const project = setup(t, {
    config: { enforcement: 'block', ui: { include: ['app/**/*.tsx'], exclude: ['app/gen/**'], unknown: 'block' } },
    prepare: prepareLinked((p) => {
      claimBySources(p, ['./app/pay/']);
      claimByContract(p, ['app/PayForm.tsx']);
    }),
  });
  project.write('src/gen/Made.tsx', 'x\n');
  project.write('src/pay/Total.tsx', 'x\n');
  project.write('src/Other.tsx', 'x\n');
  assert.equal(await beforeEdit(project, 'app/pay/Total.tsx'), null);
  assert.match(denialOf(await beforeEdit(project, 'app/Other.tsx')), /no feature or component claims it/);
  const result = check(project);
  assertReported(result, 'errors', 'src/pay/Total.tsx', 'not covered by the verification');
  assertReported(result, 'errors', 'src/Other.tsx', 'belongs to no feature');
  assertNotReported(result, 'Made.tsx');
});

test('an entry of ui.exclude that goes through a link does not exclude the real folder', async (t) => {
  const project = setup(t, {
    config: { enforcement: 'block', ui: { include: ['src/**/*.tsx'], exclude: ['app/**'], unknown: 'block' } },
    prepare: prepareLinked((p) => claimBySources(p, ['src/pay/**'])),
  });
  project.write('src/Other.tsx', 'x\n');
  assert.match(denialOf(await beforeEdit(project, 'src/Other.tsx')), /no feature or component claims it/);
  assertReported(check(project), 'errors', 'src/Other.tsx', 'belongs to no feature');

  // Also when the UI is included through another link, and not when the real name is excluded.
  fs.symlinkSync(path.join(project.root, 'src'), path.join(project.root, 'web'), 'junction');
  fs.appendFileSync(path.join(project.root, '.git/info/exclude'), 'web\n');
  project.configure({ enforcement: 'block', ui: { include: ['web/**/*.tsx'], exclude: ['app/**', 'src/gen/**'], unknown: 'block' } });
  project.write('src/gen/Made.tsx', 'x\n');
  const result = check(project);
  assertReported(result, 'errors', 'src/Other.tsx', 'belongs to no feature');
  assertNotReported(result, 'Made.tsx');
});

test('a feature that claims a file by its sources comes before an audit that lists it', async (t) => {
  const project = setup(t, {
    config: CONFIG,
    prepare: (p) => {
      p.write('src/Total.tsx', 'x\n');
      p.addFeature('look', 'audit');
      claimBySources(p, [], 'look');
      claimByContract(p, ['src/Total.tsx', 'lib/Alone.tsx'], 'look');
    },
  });
  assert.equal(await beforeEdit(project, 'src/Total.tsx'), null);
  assert.match(denialOf(await beforeEdit(project, 'lib/Alone.tsx')), /no feature or component claims it/);
  project.write('src/Total.tsx', 'y\n');
  project.write('lib/Alone.tsx', 'y\n');
  const result = check(project);
  assertReported(result, 'errors', 'src/Total.tsx', 'not covered by the verification', 'evidence checkout');
  assertReported(result, 'errors', 'lib/Alone.tsx', 'belongs to no feature');

  // What the feature lacks counts, as for any file it claims.
  project.editNode('screens.json', 'SCR-pay-aaaa', { title: 'another' });
  assert.match(denialOf(await beforeEdit(project, 'src/Total.tsx')), /checkout is not ready for code/);
});
