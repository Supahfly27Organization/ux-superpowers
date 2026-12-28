'use strict';

// Patterns that can match no file make a file invalid. Otherwise nothing is checked, and nobody hears of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadFeature } = require('../scripts/lib/artifacts.cjs');
const { loadConfig } = require('../scripts/lib/config.cjs');
const { matchGlob } = require('../scripts/lib/paths.cjs');
const { CONFIG, check, assertReported, setup: setupRepository, editForm } = require('./check-helpers.cjs');
const { beforeEdit, contextOf, denialOf, setup } = require('./hooks-helpers.cjs');

const BRACES = 'src/**/*.{ts,tsx,css}';
const PER_ENDING = /one pattern per ending/;

function errorsOf(t, ui) {
  const project = setup(t, { config: { ui } });
  return loadConfig(project.root).errors;
}

test('a ui pattern that can match no file makes the config invalid, and the error says what to write', (t) => {
  for (const [name, glob, hint] of [
    ['include', BRACES, PER_ENDING], ['exclude', '**/*.{test,spec}.*', PER_ENDING], ['include', '*.[jt]sx', PER_ENDING],
    ['include', 'src/*[ab]/x.ts', /one pattern/], ['include', '!src/gen/**', /ui\.exclude/], ['exclude', '!src/keep.ts', /ui\.exclude/],
    ['include', './', /empty.*"src\/"/],
  ]) {
    const errors = errorsOf(t, { [name]: ['src/**', glob] });
    assert.equal(errors.length, 1, glob);
    assert.ok(errors[0].startsWith(`config.json: /ui/${name}/1: ${JSON.stringify(glob)} `), errors[0]);
    assert.match(errors[0], hint);
  }
  assert.deepEqual(errorsOf(t, { exclude: ['**/*[ab].ts', './'] }), []);
});

test('a source that can match no file makes the feature invalid', (t) => {
  const project = setup(t);
  for (const [glob, hint] of [[BRACES, PER_ENDING], ['!src/**', /ui\.exclude/], ['./', /empty/]]) {
    project.edit('feature.json', (data) => { data.sources = [glob]; });
    const { feature, invalid } = loadFeature(project.root, 'checkout');
    assert.equal(feature, null);
    assert.equal(invalid.length, 1);
    assert.equal(invalid[0].file, `${project.dir}/feature.json`);
    assert.ok(invalid[0].message.startsWith(`/sources/0: ${JSON.stringify(glob)} `), invalid[0].message);
    assert.match(invalid[0].message, hint);
  }
  project.edit('feature.json', (data) => { data.sources = ['src/*.[ab].ts']; });
  assert.deepEqual(loadFeature(project.root, 'checkout').invalid, []);
});

test('paths of Next.js are ordinary patterns, in the config and in the sources', (t) => {
  const files = ['app/[id]/page.tsx', 'app/[[...slug]]/page.tsx', 'app/(shop)/@modal/(.)cart/page.tsx'];
  const project = setup(t, { config: { ui: { include: files } } });
  project.edit('feature.json', (data) => { data.sources = files; });
  const { config, errors } = loadConfig(project.root);
  const { feature, invalid } = loadFeature(project.root, 'checkout');
  assert.deepEqual([...errors, ...invalid], []);
  for (const file of files) {
    for (const globs of [config.ui.include, feature.sources]) {
      assert.deepEqual(globs.filter((glob) => matchGlob(file, glob)), [file]);
    }
  }
});

test('the hook and the check name such a pattern', async (t) => {
  const project = setupRepository(t, { config: { enforcement: 'block', ui: { include: [BRACES] } } });
  assert.match(contextOf(await beforeEdit(project, 'src/New.tsx')), /config is invalid.*\{ts,tsx,css\}.*one pattern per ending/s);
  editForm(project);
  assertReported(check(project), 'errors', CONFIG.split('/').at(-1), BRACES, 'one pattern per ending');

  const claimed = setup(t, { config: { enforcement: 'block', ui: { unknown: 'block' } } });
  claimed.edit('feature.json', (data) => { data.sources = [BRACES]; });
  const output = await beforeEdit(claimed, 'src/New.tsx');
  assert.equal(denialOf(output), undefined);
  assert.match(contextOf(output), /cannot be read: .*checkout\/feature\.json/);
});
