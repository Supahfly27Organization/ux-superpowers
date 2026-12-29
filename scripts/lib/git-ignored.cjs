'use strict';

const { spawnSync } = require('node:child_process');

/**
 * Which of these paths, from the root of the project, git would leave out of a commit. A file that is committed already is none of
 * them. Without git or a repository there is nothing to say.
 */
function findIgnored(root, paths) {
  if (!paths.length) return [];
  const { status, stdout } = spawnSync('git', ['check-ignore', '--stdin', '-z'], {
    cwd: root, input: paths.join('\0'), encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  });
  return status === 0 ? stdout.split('\0').filter(Boolean) : [];
}

module.exports = { findIgnored };
