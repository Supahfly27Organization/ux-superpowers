'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runCheck } = require('../scripts/lib/check.cjs');
const { coversFor, deriveFeature } = require('../scripts/lib/derive.cjs');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { makeFeature } = require('./helpers.cjs');
const {
  DOCS, CONFIG, UI, FORM, NEW_PAGE, BUTTON, commit, startRepository, setup, check, merge, assertClean, assertReported, assertNotReported,
  recordFile, editForm,
} = require('./check-helpers.cjs');

// ---- records

test('a record that was valid at the merge base may not be modified or deleted, in every mode', (t) => {
  for (const enforcement of ['off', 'warn']) {
    const project = setup(t, { config: { enforcement }, prepare: (p) => p.find({ severity: 'minor' }) });
    const files = ['decisions', 'evidence', 'findings'].map((folder) => recordFile(project, folder));
    project.write(files[0], `${project.readText(files[0])}\n\n`);
    project.remove(files[1]);
    project.write(files[2], '{}');
    const result = check(project);
    for (const file of files) assertReported(result, 'errors', file, 'never changed', uxCommand('status'));
  }
});

test('a file in a record folder that never was a record can be repaired or removed', (t) => {
  const project = setup(t, {
    prepare: (p) => {
      for (const name of ['notes.json', 'x.tmp', 'Thumbs.db', '.keep']) p.write(`${p.dir}/evidence/${name}`, '{}');
    },
  });
  for (const name of ['notes.json', 'x.tmp', 'Thumbs.db', '.keep']) project.remove(`${project.dir}/evidence/${name}`);
  assertClean(check(project));
});

test('a folder that only has the name of a record folder holds ordinary files', (t) => {
  const project = setup(t, {
    prepare: (p) => {
      p.write('src/evidence/upload.ts', 'x\n');
      p.write(`${DOCS}/notes/decisions/a.md`, 'x\n');
    },
  });
  project.remove('src/evidence/upload.ts');
  project.write(`${DOCS}/notes/decisions/a.md`, 'y\n');
  assertClean(check(project));
});

test('an invalid record or artifact is an error, also when enforcement is off, and named once', (t) => {
  const project = setup(t, { config: { enforcement: 'off' } });
  project.write(`${project.dir}/screens.json`, '{ not json');
  project.write(`${project.dir}/evidence/notes.json`, '{}');
  project.write(`${DOCS}/project/tokens.json`, '{ not json');
  project.addFeature('other');
  const result = check(project);
  assertReported(result, 'errors', `${project.dir}/screens.json`, 'not valid JSON', uxCommand('status'));
  assertReported(result, 'errors', `${project.dir}/evidence/notes.json`, 'not a record file');
  assertReported(result, 'errors', `${DOCS}/project/tokens.json`, 'not valid JSON');
  assert.equal(new Set(result.errors).size, result.errors.length);
});

test('an error in config.json is an error in every mode', (t) => {
  const project = setup(t);
  project.write(CONFIG, { schema: 'ux/config@1', enforcement: 'off', nonsense: true });
  assertReported(check(project), 'errors', 'config.json', 'nonsense', uxCommand('status'));
});

// ---- the rules that judge a change

test('a change of config.json, changeType or sources is warned about, also with enforcement off', (t) => {
  const project = setup(t);
  project.configure({ enforcement: 'off' });
  project.edit('feature.json', (data) => { data.sources = ['nothing/**']; data.changeType = 'audit'; });
  const result = check(project);
  assert.equal(result.ok, true);
  assertReported(result, 'warnings', CONFIG, 'rules it is judged by');
  assertReported(result, 'warnings', `${project.dir}/feature.json`, 'changeType', 'sources', 'rules it is judged by');
});

test('a new feature does not count as a change of the rules', (t) => {
  const project = setup(t);
  project.addPlain('fix', 'bugfix', []);
  assertClean(check(project));
});

test('an empty ui.include is warned about unless enforcement is off', (t) => {
  const project = setup(t, { config: { enforcement: 'block', ui: { include: [] } } });
  editForm(project);
  const result = check(project);
  assert.deepEqual(result.errors, []);
  assertReported(result, 'warnings', 'ui.include', 'no UI file is checked', 'sources');
  const off = setup(t, { config: { enforcement: 'off', ui: { include: [] } } });
  assertClean(check(off));
});

// ---- open checkpoints and coverage

test('a UI file of a feature with an open checkpoint is an error in block and a warning in warn', (t) => {
  for (const [enforcement, kind] of [['block', 'errors'], ['warn', 'warnings']]) {
    const notReady = setup(t, { make: makeFeature, config: { enforcement } });
    editForm(notReady);
    const first = check(notReady);
    assertReported(first, kind, FORM, 'not ready for code', uxCommand('request project foundation'));
    assert.equal(first[kind].length, 1);

    const unverified = setup(t, { config: { enforcement } });
    editForm(unverified);
    assertReported(check(unverified), kind, FORM, 'verified', 'out of date', uxCommand('status checkout'));
  }
});

test('a changed UI file that no evidence names is not covered, although the feature is verified', (t) => {
  const project = setup(t, { prepare: (p) => p.write('src/Header.tsx', 'a\n') });
  project.write('src/Header.tsx', 'b\n');
  project.write('src/New.tsx', 'c\n');
  const result = check(project);
  for (const file of ['src/Header.tsx', 'src/New.tsx']) {
    assertReported(result, 'errors', file, 'changed but not covered by the verification',
      uxCommand(`evidence checkout engineering-tests --verdict <verdict> --source "${file}" --by <role>:<agent-id>`));
  }
  project.cover('checkout', ['src/Header.tsx', 'src/New.tsx', FORM]);
  assertClean(check(project));
});

test('a bug fix whose evidence names one of two changed files does not cover the other', (t) => {
  const project = setup(t, {
    prepare: (p) => {
      p.write('lib/A.tsx', 'a\n');
      p.write('lib/B.tsx', 'b\n');
    },
  });
  project.addPlain('fix', 'bugfix', ['lib/**']);
  project.write('lib/A.tsx', 'a2\n');
  project.write('lib/B.tsx', 'b2\n');
  project.cover('fix', ['lib/A.tsx']);
  const result = check(project);
  assertReported(result, 'errors', 'lib/B.tsx', 'not covered');
  assertNotReported(result, 'lib/A.tsx');
});

test('failed or outdated evidence does not cover a file, a waiver or exception of verified does', (t) => {
  const prepare = (p) => {
    p.addPlain('fix', 'bugfix', ['lib/**']);
    p.write('lib/A.tsx', 'a\n');
    p.cover('fix', ['lib/A.tsx']);
  };
  const stale = setup(t, { prepare });
  stale.write('lib/A.tsx', 'a2\n');
  assertReported(check(stale), 'errors', 'lib/A.tsx', 'fix');

  const failed = setup(t, { prepare });
  failed.write('lib/A.tsx', 'a2\n');
  failed.cover('fix', ['lib/A.tsx']);
  failed.prove('engineering-tests', { verdict: 'fail', covers: {}, sources: {} }, 'fix');
  assertReported(check(failed), 'errors', 'lib/A.tsx', 'fix');

  const waived = setup(t, { prepare });
  waived.write('lib/A.tsx', 'a2\n');
  waived.write(`${waived.dir}/handoff.json`, waived.readText(`${waived.dir}/handoff.json`));
  waived.addFeature('urgent', 'emergency');
  waived.edit('feature.json', (data) => { data.sources = ['lib/**']; }, 'urgent');
  waived.edit('feature.json', (data) => { data.sources = []; }, 'fix');
  waived.decide('urgent', 'verified', { decision: 'exception', reason: 'outage', expires: '2099-01-01T00:00:00Z', covers: {} });
  assertNotReported(check(waived), 'lib/A.tsx');

  const signed = setup(t, { prepare: (p) => p.write('src/Header.tsx', 'a\n') });
  signed.write('src/Header.tsx', 'b\n');
  editForm(signed);
  signed.decide('checkout', 'verified', {
    decision: 'waive', reason: 'later', expires: '2099-01-01T00:00:00Z', covers: coversFor(signed.root, 'checkout', 'verified'),
  });
  assertClean(check(signed));
});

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

// ---- unknown UI files

test('an unknown UI file follows ui.unknown, which never goes beyond enforcement', (t) => {
  const cases = [['block', 'block', 'errors'], ['block', 'warn', 'warnings'], ['warn', 'block', 'warnings']];
  for (const [unknown, enforcement, kind] of cases) {
    const project = setup(t, { config: { enforcement, ui: { unknown } } });
    project.write('pages/About.tsx', 'x\n');
    const result = check(project);
    assertReported(result, kind, 'pages/About.tsx', 'no feature', uxCommand('feature <slug>'));
    assert.equal(result.ok, kind === 'warnings');
  }
  for (const config of [{ enforcement: 'block', ui: { unknown: 'off' } }, { enforcement: 'off', ui: { unknown: 'block' } }]) {
    const silent = setup(t, { config });
    silent.write('pages/About.tsx', 'x\n');
    assertClean(check(silent));
  }
});

test('an audit does not speak for a file, also not through a component it lists', (t) => {
  const project = setup(t, { config: { enforcement: 'block', ui: { unknown: 'block' } } });
  project.edit('feature.json', (data) => { data.changeType = 'audit'; });
  editForm(project);
  const result = check(project);
  assertReported(result, 'errors', FORM, 'no feature');
  assertReported(result, 'warnings', 'changeType', 'rules it is judged by');
});

test('deleting a UI file that no feature claims is not unknown UI', (t) => {
  const project = setup(t, {
    config: { enforcement: 'block', ui: { unknown: 'block' } },
    prepare: (p) => p.write('pages/Old.tsx', 'x\n'),
  });
  project.remove('pages/Old.tsx');
  assertClean(check(project));
});

test('a deleted file of an unverified feature is still reported', (t) => {
  const project = setup(t);
  project.remove(FORM);
  assertReported(check(project), 'errors', FORM, 'verified');
});

// ---- external approval

test('external-verified needs the names of the approving reviewers', (t) => {
  const approvals = { releaseAssurance: 'external-verified' };
  const project = setup(t, { config: { approvals } });
  for (const approvers of [[], ['', ' ']]) {
    assertReported(check(project, approvers), 'errors', CONFIG, '--approvers', uxCommand('check'));
  }
  assertClean(check(project, ['sam']));
});

// ---- speed

test('many changed files of many features are judged quickly', (t) => {
  const project = setup(t, {
    prepare: (p) => {
      for (let i = 0; i < 15; i += 1) p.addFeature(`area-${i}`);
    },
  });
  for (let i = 0; i < 60; i += 1) project.write(`src/Page${i}.tsx`, 'x\n');
  commit(project.root);
  const start = Date.now();
  runCheck(project.root, { base: 'main', approvers: [] });
  const took = Date.now() - start;
  t.diagnostic(`60 files, 16 features: ${took} ms`);
  assert.ok(took < 4000, `took ${took} ms`);
});
