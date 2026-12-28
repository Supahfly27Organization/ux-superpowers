'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { makeProject } = require('./helpers.cjs');
const {
  CONFIG, UI, FORM, UX, git, commit, startRepository, setup, check,
} = require('./check-helpers.cjs');

// ---- the command

function ux(cwd, args, env = process.env) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [UX, ...args], { cwd, encoding: 'utf8', env });
  return { exit: status, stdout, stderr };
}

test('a backend-only change passes and only names the project', (t) => {
  const project = setup(t);
  project.write('src/api/orders.ts', 'export const orders = [];\n');
  commit(project.root);
  const { exit, stdout, stderr } = ux(project.root, ['check', '--base', 'main', '--approvers', '']);
  assert.deepEqual([exit, stderr], [0, '']);
  assert.match(stdout, /^Checked the project in the repository root\n$/);
});

test('a UI edit made through a shell is caught, because only the diff matters', (t) => {
  const project = setup(t);
  execFileSync(process.execPath, ['-e', `require('fs').appendFileSync('${FORM}', '// hurry\\n')`], { cwd: project.root });
  commit(project.root);
  const { exit, stdout } = ux(project.root, ['check', '--base', 'main']);
  assert.equal(exit, 1);
  assert.match(stdout, /^Error: src\/PayForm\.tsx: .*verified/m);
});

test('a project in a subfolder sees its own files, also with accents and spaces in their names', (t) => {
  const outer = makeProject({ 'README.md': 'x\n' });
  t.after(outer.cleanup);
  const inner = 'apps/a web é';
  outer.write(`${inner}/${CONFIG}`, { schema: 'ux/config@1', ui: UI });
  startRepository(outer.root);
  outer.write(`${inner}/pages/Página de début.tsx`, 'x\n');
  outer.write('pages/Elsewhere.tsx', 'x\n');
  commit(outer.root);
  const { exit, stdout } = ux(path.join(outer.root, inner), ['check', '--base', 'main']);
  assert.equal(exit, 0);
  assert.match(stdout, /^Checked the project in apps\/a web é\/$/m);
  assert.match(stdout, /^Warning: pages\/Página de début\.tsx: /m);
  assert.doesNotMatch(stdout, /Elsewhere/);
});

test('whatever keeps the change from being read ends with exit 2 and its own reason', (t) => {
  const project = setup(t);
  project.write('README.md', 'x\n');
  commit(project.root);
  const clone = makeProject();
  t.after(clone.cleanup);
  git(clone.root, 'clone', '-q', '--depth', '1', pathToFileURL(project.root).href, 'copy');
  const loose = makeProject({ [CONFIG]: { schema: 'ux/config@1' } });
  t.after(loose.cleanup);
  const bare = { ...process.env, PATH: os.tmpdir(), Path: os.tmpdir() };
  const depth = /fetch-depth: 0/;
  const cases = [
    [project.root, '--base=--output=stolen', /may not start with "-"/, false],
    [project.root, '--base=no-such-branch', depth, true],
    [path.join(clone.root, 'copy'), '--base=HEAD', /shallow/, true],
    [loose.root, '--base=main', /not a git repository/i, false],
    [project.root, '--base=main', /git is not installed/, false, bare],
  ];
  for (const [cwd, base, pattern, isDepth, env] of cases) {
    const { exit, stdout, stderr } = ux(cwd, ['check', base], env);
    assert.deepEqual([exit, stdout], [2, ''], stderr);
    assert.match(stderr, pattern);
    assert.equal(depth.test(stderr), isDepth, stderr);
    assert.ok(!fs.existsSync(path.join(cwd, 'stolen')));
  }
});

test('the command needs --base and is listed in the help', (t) => {
  const project = setup(t);
  assert.equal(ux(project.root, ['check']).exit, 2);
  assert.match(ux(project.root, ['help']).stdout, /ux check --base <ref>/);
});
