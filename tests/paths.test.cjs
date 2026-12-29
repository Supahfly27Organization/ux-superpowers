'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  describeUnmatched, explainPattern, findRoot, layout, toRel, samePath, matchGlob, unmatchedEntries, unmatchedGlobs,
} = require('../scripts/lib/paths.cjs');
const { makeProject, assertGrowsInProportion } = require('./helpers.cjs');

const ignoresCase = process.platform !== 'linux';

test('nearest config wins in a monorepo', (t) => {
  const p = makeProject({ 'docs/ux-superpowers/config.json': {}, 'apps/web/docs/ux-superpowers/config.json': {} });
  t.after(p.cleanup);
  assert.equal(findRoot(path.join(p.root, 'apps/web/src/a.tsx')), path.join(p.root, 'apps', 'web'));
  assert.equal(findRoot(path.join(p.root, 'other/b.ts')), p.root);
});

test('the start folder itself can be the root', (t) => {
  const p = makeProject({ 'docs/ux-superpowers/config.json': {} });
  t.after(p.cleanup);
  assert.equal(findRoot(p.root), p.root);
});

test('no config above means no root', (t) => {
  const p = makeProject({ 'src/a.tsx': '' });
  t.after(p.cleanup);
  assert.equal(findRoot(path.join(p.root, 'src', 'a.tsx')), null);
});

test('layout gives absolute paths for committed and local files', () => {
  const root = path.resolve('project');
  const docs = path.join(root, 'docs', 'ux-superpowers');
  const local = path.join(root, '.ux-superpowers');
  assert.deepEqual(layout(root), {
    config: path.join(docs, 'config.json'),
    project: path.join(docs, 'project'),
    features: path.join(docs, 'features'),
    local,
    events: path.join(local, 'events'),
    sessions: path.join(local, 'sessions'),
    requests: path.join(local, 'requests'),
  });
});

test('relative paths use forward slashes and keep their spelling', () => {
  const root = path.resolve('my project');
  assert.equal(toRel(root, path.join(root, 'src', 'Écran Un', 'A.tsx')), 'src/Écran Un/A.tsx');
  assert.equal(toRel(root, path.resolve('other.ts')), '../other.ts');
});

test('a root written in another case still gives a relative path', { skip: !ignoresCase }, () => {
  const root = path.resolve('My Project');
  assert.equal(toRel(root.toUpperCase(), path.join(root, 'Src', 'A.tsx')), 'Src/A.tsx');
});

test('backslashes separate folders on Windows', { skip: process.platform !== 'win32' }, () => {
  assert.equal(toRel('C:\\app', 'c:/app/src\\A.tsx'), 'src/A.tsx');
  assert.ok(matchGlob('src\\ui\\a.tsx', 'src/ui/**'));
});

test('globs', () => {
  assert.ok(matchGlob('src/ui/a/B é.tsx', 'src/ui/**'));
  assert.ok(!matchGlob('src/uix/a.tsx', 'src/ui/**'));
  assert.ok(matchGlob('src/a.test.tsx', '**/*.test.*'));
});

test('a leading or middle **/ also matches no folder', () => {
  assert.ok(matchGlob('a.test.tsx', '**/*.test.*'));
  assert.ok(matchGlob('src/a.tsx', 'src/**/a.tsx'));
  assert.ok(!matchGlob('src/xa.tsx', 'src/**/a.tsx'));
});

test('a glob may start with ./', () => {
  assert.ok(matchGlob('src/a.tsx', './src/*.tsx'));
  assert.ok(matchGlob('a.tsx', './**/*.tsx'));
});

test('a trailing slash means everything below that folder', () => {
  assert.ok(matchGlob('src/ui/a/b.tsx', 'src/ui/'));
  assert.ok(matchGlob('apps/web/generated/a.ts', './**/generated/'));
  assert.ok(!matchGlob('src/uix/a.tsx', 'src/ui/'));
  assert.ok(!matchGlob('src/ui', 'src/ui/'));
});

test('* and ? stay inside one folder', () => {
  assert.ok(matchGlob('src/a.tsx', 'src/*.tsx'));
  assert.ok(!matchGlob('src/ui/a.tsx', 'src/*.tsx'));
  assert.ok(matchGlob('src/a1.ts', 'src/a?.ts'));
  assert.ok(!matchGlob('src/a/.ts', 'src/a?.ts'));
});

test('other glob characters are literal', () => {
  assert.ok(matchGlob('app/(auth)/[id].tsx', 'app/(auth)/[id].tsx'));
  assert.ok(!matchGlob('src/axts', 'src/a.ts'));
});

test('Windows and macOS paths ignore case, Linux paths do not', () => {
  assert.equal(samePath('SRC/Ui/A.tsx', 'src/ui/a.tsx'), ignoresCase);
  assert.equal(matchGlob('SRC/Ui/A.tsx', 'src/ui/**'), ignoresCase);
});

test('composed and decomposed accents name the same path', { skip: !ignoresCase }, () => {
  assert.ok(samePath('src/e\u0301.tsx', 'src/\u00e9.tsx'));
  assert.ok(matchGlob('src/e\u0301.tsx', 'src/\u00e9.tsx'));
});

test('repeated wildcards stay fast', async (t) => {
  const globs = [`${'**/'.repeat(9)}x.tsx`, `${'**/a/'.repeat(9)}x.tsx`, `${'**'.repeat(9)}x`, `${'*a'.repeat(9)}x`,
    `${'**a'.repeat(9)}x`];
  for (const glob of globs) {
    /** Matches a path of many folders and a long name against the glob, each of about `length` characters. */
    const match = (length) => {
      const deep = `${'a/'.repeat(length / 2)}b.ts`;
      const name = 'a'.repeat(length);
      return () => {
        assert.equal(matchGlob(deep, glob), false);
        assert.equal(matchGlob(name, glob), false);
      };
    };
    await assertGrowsInProportion(t, glob, match(500), match(1_000), 5);
  }
});

test('repeated folder wildcards mean the same as one', () => {
  for (const rel of ['x.tsx', 'a/x.tsx', 'a/b/x.tsx']) assert.equal(matchGlob(rel, '**/**/**/x.tsx'), true, rel);
  assert.equal(matchGlob('a/yx.tsx', '**/**/x.tsx'), false);
  assert.equal(matchGlob('src/x.tsx', 'src/**/**/x.tsx'), true);
  assert.equal(matchGlob('src/\u{1F600}.tsx', 'src/?.tsx'), true);
});

test('a pattern that can never match says why', () => {
  assert.match(explainPattern('src', 'ui.include'), /src\/\*\*/);
  assert.match(explainPattern('/src/**', 'ui.include'), /without the leading/);
  assert.match(explainPattern('.', 'ui.include'), /\*\*/);
});

test('only ui.include gets these hints, and only for what looks wrong', () => {
  for (const glob of ['src', '/src/**', '.']) {
    for (const setting of ['sources', 'ui.exclude']) assert.equal(explainPattern(glob, setting), null, `${setting} ${glob}`);
  }
  for (const glob of ['src/', 'src/**', 'src/App.tsx', '*']) assert.equal(explainPattern(glob, 'ui.include'), null, glob);
});

test('on Linux and macOS a backslash gets the hint to use "/"', { skip: process.platform === 'win32' }, () => {
  assert.match(explainPattern('src\\**', 'ui.include'), /Use "\/"/);
});

test('unmatchedGlobs names only what matches no file', () => {
  assert.deepEqual(unmatchedGlobs(['src/**', 'app/**'], ['src/a.tsx']), ['app/**']);
});

test('unmatchedGlobs reads no further once every pattern has matched', () => {
  function* files() {
    yield 'src/a.tsx';
    throw new Error('read on');
  }
  assert.deepEqual(unmatchedGlobs(['src/**'], files()), []);
});

test('a file among the plugin documents does not count for an entry of ui.include', () => {
  const files = ['docs/ux-superpowers/features/checkout/prototype.html', 'docs/guide.md'];
  const entries = ['**/*.html', 'docs/ux-superpowers/**', 'docs/**'];
  assert.deepEqual(unmatchedEntries(path.resolve('project'), entries, () => files), entries.slice(0, 2));
});

test('an entry for the documents of the plugin says that they never count', () => {
  for (const entry of ['docs/ux-superpowers/**', './docs/ux-superpowers/features/', 'docs/ux-superpowers', '/docs/ux-superpowers/**/*.html']) {
    const text = describeUnmatched(entry);
    assert.match(text, /^ui\.include ".*" matches no file: .*docs\/ux-superpowers\/ never counts as UI.*Take the entry out/, entry);
    assert.doesNotMatch(text, /yet|write/i, entry);
  }
  for (const entry of ['docs/ux-superpowers-app/**', 'docs/**/*.html']) assert.match(describeUnmatched(entry), /matches no file yet/, entry);
});

test('the hint for a leading "/" is also the hint for what is left', () => {
  assert.match(explainPattern('/src', 'ui.include'), /without the leading "\/": "src"[^]*"src\/\*\*"/);
  assert.match(explainPattern('/.', 'ui.include'), /without the leading "\/"[^]*"\*\*"/);
  assert.doesNotMatch(explainPattern('/src/**', 'ui.include'), /For a folder/);
});

test('an entry that leads through a link matches the files behind it', (t) => {
  const p = makeProject({ 'src/a.tsx': '' });
  t.after(p.cleanup);
  try {
    fs.symlinkSync(path.join(p.root, 'src'), path.join(p.root, 'linked'), 'junction');
  } catch (error) {
    t.skip(`links cannot be created here: ${error.code}`);
    return;
  }
  // As in the check, which knows the files only as git does: by the place behind the link.
  assert.deepEqual(unmatchedEntries(p.root, ['linked/**', 'linked/*.vue'], () => ['src/a.tsx']), ['linked/*.vue']);
});
