'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

const REPO = path.join(__dirname, '..');
// Git on Windows cannot write a file whose whole path has more than 259 characters, unless somebody has changed a setting. People install the
// plugin deep in their home folder, so this leaves 158 for the folder.
const MOST = 100;

test('no file has a path that is too long for a clone on Windows', (t) => {
  const { status, stdout } = spawnSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (status !== 0) return t.skip('this is no repository of git');
  const long = stdout.split('\0').filter((file) => file.length > MOST).map((file) => `${file.length} ${file}`);
  assert.deepEqual(long.slice(0, 10), [], `${long.length} paths have more than ${MOST} characters. With them, a clone or an update of the plugin on Windows stops with "Filename too long". Give the files or folders shorter names`);
});
