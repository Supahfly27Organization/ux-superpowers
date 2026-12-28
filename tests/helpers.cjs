'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** A temporary project on disk. Strings are written as they are, objects as JSON. */
function makeProject(files = {}) {
  // The native real path resolves the macOS /tmp symlink and Windows short names.
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ux test ')));

  const write = (rel, content) => {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const isRaw = typeof content === 'string' || Buffer.isBuffer(content);
    fs.writeFileSync(file, isRaw ? content : JSON.stringify(content, null, 2) + '\n');
  };
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const cleanup = () => fs.rmSync(root, { recursive: true, force: true });

  for (const [rel, content] of Object.entries(files)) write(rel, content);
  return { root, write, read, cleanup };
}

module.exports = { makeProject };
