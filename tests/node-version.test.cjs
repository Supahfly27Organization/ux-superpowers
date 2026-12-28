'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { explainOldNode } = require('../scripts/lib/node-version.cjs');
const { HOOK, UX, contextOf, setup, start } = require('./hooks-helpers.cjs');

const OLD = '18.19.0';
const NEEDS = `UX Superpowers needs Node 22 or later, this is ${OLD}`;

/** Runs a script of the plugin in a Node that says it is an old one. */
function startOld(t, args, cwd, input = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ux-old-node-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const preload = path.join(folder, 'old.cjs');
  fs.writeFileSync(preload, `Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '${OLD}' } });\n`);
  return start(['--require', preload, ...args], cwd, JSON.stringify({ cwd, ...input }));
}

test('Node 22 and later are new enough', () => {
  for (const version of ['22.0.0', '24.1.0', '100.0.0']) assert.equal(explainOldNode(version), null);
  for (const version of ['0.12.18', '8.17.0', '21.7.3']) assert.match(explainOldNode(version), /needs Node 22 or later, this is /);
});

test('an older Node gives one clear message on the command line', async (t) => {
  const { root } = setup(t);
  const { exit, stdout, stderr } = await startOld(t, [UX, 'status'], root);
  assert.equal(exit, 2);
  assert.equal(stdout, '');
  assert.ok(stderr.startsWith(NEEDS), stderr);
  assert.equal(stderr.trim().split('\n').length, 1);
});

test('with an older Node the hooks say so where it matters, and stop nothing', async (t) => {
  const project = setup(t);
  const run = (event, cwd = project.root) => startOld(t, [HOOK, event], cwd);
  const [session, typed, edit, elsewhere, typedElsewhere] = await Promise.all([
    run('session-start'), run('user-prompt-expansion'), run('pre-tool-use'),
    run('session-start', os.tmpdir()), run('user-prompt-expansion', os.tmpdir()),
  ]);
  for (const { exit } of [session, typed, edit, elsewhere]) assert.equal(exit, 0);
  const started = JSON.parse(session.stdout);
  assert.equal(started.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.ok(contextOf(started).startsWith(NEEDS), contextOf(started));
  assert.match(contextOf(started), /no edit is checked/);
  for (const { stdout } of [typed, typedElsewhere]) {
    assert.equal(JSON.parse(stdout).hookSpecificOutput.hookEventName, 'UserPromptExpansion');
    assert.ok(contextOf(JSON.parse(stdout)).startsWith(`Nothing was recorded. ${NEEDS}`));
  }
  assert.equal(edit.stdout, '');
  assert.ok(edit.stderr.includes(NEEDS));
  assert.equal(elsewhere.stdout, '');
});

test('what an old Node reads first has no syntax that it does not know', () => {
  for (const name of ['ux.cjs', 'hook.cjs', 'lib/node-version.cjs']) {
    const text = fs.readFileSync(path.join(__dirname, '..', 'scripts', name), 'utf8');
    assert.doesNotMatch(text, /\?\?|\?\.(?!\d)|\|\|=|&&=|\d_\d|\bstatic\b|^await\b/m, name);
    const first = /^const .*require\((.*?)\)/m.exec(text);
    if (name !== 'lib/node-version.cjs') assert.equal(first[1], "'./lib/node-version.cjs'", name);
  }
});
