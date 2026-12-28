'use strict';

const fs = require('node:fs');
const path = require('node:path');

// The default file systems of Windows and macOS ignore case; those of Linux do not.
const IGNORES_CASE = process.platform === 'win32' || process.platform === 'darwin';

/** The form of a path or glob that is used for comparing, never for opening files. */
function fold(text) {
  const slashed = text.split(path.sep).join('/');
  return IGNORES_CASE ? slashed.normalize('NFC').toLowerCase() : slashed;
}

function layout(root) {
  const base = path.resolve(root);
  const docs = path.join(base, 'docs', 'ux-superpowers');
  const local = path.join(base, '.ux-superpowers');
  return {
    config: path.join(docs, 'config.json'),
    project: path.join(docs, 'project'),
    features: path.join(docs, 'features'),
    local,
    events: path.join(local, 'events'),
    sessions: path.join(local, 'sessions'),
    requests: path.join(local, 'requests'),
  };
}

/** The nearest folder at or above startPath that holds a project config, or null. */
function findRoot(startPath) {
  let dir = path.resolve(startPath);
  for (;;) {
    if (fs.existsSync(layout(dir).config)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function segments(absPath) {
  return path.resolve(absPath).split(path.sep).filter(Boolean);
}

/** absPath relative to root, with forward slashes and its own spelling. */
function toRel(root, absPath) {
  const rootParts = segments(root);
  const parts = segments(absPath);
  // path.relative compares case exactly on macOS, so match the root ourselves.
  const inside = rootParts.every((part, i) => i < parts.length && fold(part) === fold(parts[i]));
  if (inside) return parts.slice(rootParts.length).join('/');
  return path.relative(root, absPath).split(path.sep).join('/');
}

function samePath(a, b) {
  return fold(path.resolve(a)) === fold(path.resolve(b));
}

const WILDCARDS = { '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' };

/**
 * `**` crosses folders, `*` and `?` do not; every other character is literal.
 * A leading `./` is ignored and a trailing `/` means everything below that folder.
 */
function matchGlob(rel, glob) {
  const source = fold(glob)
    .replace(/^\.\//, '')
    .replace(/\/$/, '/**')
    .split(/(\*\*\/|\*\*|\*|\?)/)
    .map((token) => WILDCARDS[token] ?? token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('');
  return new RegExp(`^${source}$`, 'su').test(fold(rel));
}

/** How to run the command line: `ux` is not on PATH, so messages name the script itself. */
function uxCommand(args) {
  const script = path.join(__dirname, '..', 'ux.cjs').split(path.sep).join('/');
  return `node "${script}" ${args}`;
}

module.exports = { findRoot, layout, toRel, samePath, matchGlob, uxCommand };
