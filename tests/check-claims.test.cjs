'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { makeFeature } = require('./helpers.cjs');
const {
  DOCS, CONFIG, UI, FORM, NEW_PAGE, BUTTON, startRepository, setup, check, assertClean, assertReported,
  assertNotReported,
} = require('./check-helpers.cjs');

// ---- who claims a file

test('a project that is new in the change is judged, renames included', (t) => {
  const project = makeFeature();
  t.after(project.cleanup);
  project.write(CONFIG, { schema: 'ux/config@1', ui: UI });
  project.write('.later', 'x\n');
  const docs = path.join(project.root, DOCS);
  fs.renameSync(docs, path.join(project.root, 'held'));
  startRepository(project.root);
  fs.renameSync(path.join(project.root, 'held'), docs);
  fs.renameSync(path.join(project.root, FORM), path.join(project.root, NEW_PAGE));
  assertReported(check(project), 'warnings', NEW_PAGE, 'not ready for code');
});

test('the record that names a file must be current, although the verification stays passed without it', (t) => {
  const helper = 'src/helper.tsx';
  const recordAll = (project) => {
    for (const name of ['engineering-tests', 'frontend-review', 'ux-verification']) {
      project.cover('checkout', [FORM, helper], name);
    }
  };
  const prepare = (p) => p.write(helper, 'a\n');

  const stale = setup(t, { prepare });
  stale.write(helper, 'b\n');
  recordAll(stale);
  stale.write(helper, 'c\n');
  const result = check(stale);
  assert.equal(deriveFeature(stale.root, 'checkout').checkpoints.verified.status, 'passed');
  assertReported(result, 'errors', helper, 'changed but not covered by the verification');

  // A failure since the record that names the file, although a later pass without the file keeps the feature verified.
  const failed = setup(t, { prepare });
  failed.write(helper, 'b\n');
  failed.cover('checkout', [FORM, helper]);
  failed.prove('engineering-tests', { verdict: 'fail' });
  failed.prove('engineering-tests');
  for (const name of ['frontend-review', 'ux-verification']) failed.prove(name);
  assertReported(check(failed), 'errors', helper, 'not covered');

  const fresh = setup(t, { prepare });
  fresh.write(helper, 'b\n');
  recordAll(fresh);
  assertClean(check(fresh));
});

test('every feature that claims a shared component is judged', (t) => {
  const project = setup(t, { prepare: (p) => p.addSharedButton() });
  project.addPlain('fix', 'bugfix', ['src/ui/**']);
  project.write(BUTTON, 'export const Button = () => <button />;\n');
  assertReported(check(project), 'errors', BUTTON, 'fix', 'verified');
  project.cover('fix', [BUTTON]);
  project.cover('fix', [BUTTON], 'ux-verification');
  assertNotReported(check(project), BUTTON);
});

test('a shared component without a claiming feature needs evidence that names it, and its approval', (t) => {
  const project = setup(t, { prepare: (p) => { p.addSharedButton(); p.edit('feature.json', (d) => { d.sources = []; }); } });
  project.write(BUTTON, 'export const Button = () => <button />;\n');
  assertReported(check(project), 'errors', BUTTON, 'not covered');
  project.cover('checkout', [BUTTON, FORM]);
  assertClean(check(project));

  project.editNode('components.json', 'PCMP-button-aaaa', { variants: ['wide'] }, 'project');
  assertReported(check(project), 'errors', BUTTON, 'PCMP-button-aaaa');
});
