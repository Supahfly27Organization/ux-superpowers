'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const {
  DOCS, CONFIG, UI, setup, check, merge, assertClean, assertReported, recordFile, editForm,
} = require('./check-helpers.cjs');

// ---- records and the rules that judge a change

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
