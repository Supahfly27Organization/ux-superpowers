'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** An empty folder for temporary files, so that this test sees only its own. */
function tempFolder(t) {
  const folder = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ux helpers ')));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return folder;
}

/** Runs code in a process that has this folder for temporary files. `makeProject` is there. */
function run(temp, code) {
  const env = { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp };
  const script = `const { makeProject } = require(${JSON.stringify(path.join(__dirname, 'helpers.cjs'))});\n${code}`;
  return spawnSync(process.execPath, ['-e', script], { env, encoding: 'utf8' });
}
const KILL = "makeProject({ 'a.txt': 'x' }); process.kill(process.pid, 'SIGKILL');";

test('a test process leaves no project behind, unless it is killed', (t) => {
  const temp = tempFolder(t);
  run(temp, "makeProject({ 'a.txt': 'x' }); throw new Error('before the cleanup was registered');");
  assert.deepEqual(fs.readdirSync(temp), []);
  run(temp, KILL);
  assert.equal(fs.readdirSync(temp).length, 1);
});

test('a later run removes what a killed one left, and nothing else', (t) => {
  const temp = tempFolder(t);
  run(temp, KILL);
  const [abandoned] = fs.readdirSync(temp);
  // The next one is of a running process, and the last two are not from here.
  const others = [`ux test ${process.pid} abcdef`, 'ux test abcdef', 'ux test 12ab34'];
  for (const name of others) fs.mkdirSync(path.join(temp, name));
  const next = () => {
    const { status, stderr } = run(temp, "makeProject({ 'a.txt': 'x' }).cleanup();");
    assert.equal(status, 0, stderr);
    return fs.readdirSync(temp).sort();
  };
  assert.deepEqual(next(), [abandoned, ...others].sort());
  const old = new Date(Date.now() - 2 * 3_600_000);
  for (const name of [abandoned, ...others]) fs.utimesSync(path.join(temp, name), old, old);
  assert.deepEqual(next(), others.sort());
});
