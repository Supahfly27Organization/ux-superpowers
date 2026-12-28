'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runCheck } = require('../scripts/lib/check.cjs');
const { classify, isUiFile } = require('../scripts/lib/mapping.cjs');
const { makeProject } = require('./helpers.cjs');
const { CONFIG, UI, git, commit, startRepository, setup } = require('./check-helpers.cjs');

// ---- what counts as a UI file

test('classify and the check agree on which paths are UI files', (t) => {
  const outer = makeProject({ 'README.md': 'x\n' });
  t.after(outer.cleanup);
  const inner = path.join(outer.root, 'app');
  outer.write(`app/${CONFIG}`, {
    schema: 'ux/config@1', enforcement: 'block', ui: { ...UI, exclude: ['**/*.test.*', 'gen/**'], unknown: 'block' },
  });
  startRepository(outer.root);
  const paths = [
    'src/Page.tsx', 'src/Upper.TSX', 'Gen/Made.tsx', 'gen/Other.tsx', 'src/Page.test.tsx', 'src/api/orders.ts',
    'docs/ux-superpowers/notes/Draft.tsx', 'docs/UX-Superpowers/notes/Case.tsx', 'docs/Guide.tsx', '../Outside.tsx',
  ];
  for (const rel of paths) outer.write(path.posix.join('app', rel), 'x\n');
  commit(outer.root);

  const { errors } = runCheck(inner, { base: 'main', approvers: [] });
  const byCheck = paths.filter((rel) => errors.some((line) => line.startsWith(`${rel}: `)));
  const byClassify = paths.filter((rel) => classify(inner, path.join(inner, rel)).kind === 'unknown-ui');
  assert.deepEqual(byCheck, byClassify);
  assert.ok(byClassify.includes('src/Page.tsx') && byClassify.includes('docs/Guide.tsx'), byClassify.join(', '));
  for (const rel of ['src/Page.test.tsx', 'src/api/orders.ts', 'docs/ux-superpowers/notes/Draft.tsx', '../Outside.tsx']) {
    assert.ok(!byClassify.includes(rel), rel);
    assert.equal(isUiFile(rel, { include: ['**/*'], exclude: ['**/*.test.*', '**/*.ts'] }), false, rel);
  }
});

// ---- submodules

test('a submodule is compared even where git is set to ignore submodules', (t) => {
  const project = setup(t, { config: { enforcement: 'block', ui: { unknown: 'block' } } });
  const gitlink = 'vendor/Widget.tsx';
  const commitId = git(project.root, 'rev-parse', 'HEAD').trim();
  fs.mkdirSync(path.join(project.root, gitlink), { recursive: true });
  git(project.root, 'update-index', '--add', '--cacheinfo', `160000,${commitId},${gitlink}`);
  git(project.root, 'commit', '-qm', 'submodule');
  git(project.root, 'config', 'diff.ignoreSubmodules', 'all');
  const { errors } = runCheck(project.root, { base: 'main', approvers: [] });
  assert.ok(errors.some((line) => line.startsWith(`${gitlink}: `)), errors.join('\n'));
});
