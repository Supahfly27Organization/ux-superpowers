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

/** A text that is equal for two spellings of the same path. Only for comparing. */
const pathKey = (file) => fold(path.resolve(file));

const samePath = (a, b) => pathKey(a) === pathKey(b);

function readLink(file) {
  try {
    return fs.readlinkSync(file);
  } catch {
    return null;
  }
}

/** Where a write to this path ends up. Links are followed, also when the file does not exist yet. */
function realPath(file, links = 40) {
  try {
    return fs.realpathSync.native(file);
  } catch {
    const folder = path.dirname(file);
    if (folder === file) return file;
    const parent = realPath(folder, links);
    const target = links > 0 && readLink(file); // A link to something that is not there yet.
    return target ? realPath(path.resolve(parent, target), links - 1) : path.join(parent, path.basename(file));
  }
}

/** The keys of a project-relative path: as it is written, and where it leads behind links. */
function fileKeys(root, rel) {
  const file = path.resolve(root, rel);
  return [pathKey(file), pathKey(realPath(file))];
}

/**
 * The glob and, when the folders that it starts with lead through a link, the glob for the place behind
 * it. Git knows a file only by that place.
 */
function globsBehind(root, glob) {
  const text = glob.replace(/^\.\//, '');
  const [fixed] = text.split(/[*?]/, 1);
  const end = fixed === text && !text.endsWith('/') ? text.length : fixed.lastIndexOf('/');
  if (end <= 0) return [glob];
  const start = text.slice(0, end);
  const real = toRel(realPath(path.resolve(root)), realPath(path.resolve(root, start)));
  return fold(real) === fold(start) ? [glob] : [glob, (real + text.slice(end)).replace(/^\//, '')];
}

/**
 * A function that tells whether a project-relative path names this file, as it is written or behind
 * links. It remembers its answers, because many nodes are in the same few files.
 */
function fileMatcher(root, absPath) {
  const key = pathKey(absPath);
  const known = new Map();
  return (rel) => {
    if (!known.has(rel)) known.set(rel, fileKeys(root, rel).includes(key));
    return known.get(rel);
  };
}

/**
 * The positions in `chars` that a match can have reached after `token`, given those before it.
 * Working on all positions at once keeps the time proportional to path length times glob length;
 * a regular expression tries every combination of repeated wildcards.
 */
function advance(token, chars, before) {
  const after = new Uint8Array(before.length);
  let started = false; // Some position at or before i was reached before a `**`.
  for (let i = 0; i < before.length; i += 1) {
    const previous = chars[i - 1];
    if (token === '**') after[i] = started || before[i] ? 1 : 0;
    else if (token === '**/') after[i] = before[i] || (started && previous === '/') ? 1 : 0;
    else if (token === '*') after[i] = before[i] || (i > 0 && after[i - 1] && previous !== '/') ? 1 : 0;
    else if (token === '?') after[i] = i > 0 && before[i - 1] && previous !== '/' ? 1 : 0;
    else after[i] = i > 0 && before[i - 1] && previous === token ? 1 : 0;
    started ||= before[i] === 1;
  }
  return after;
}

/**
 * `**` crosses folders, `*` and `?` do not; every other character is literal.
 * A leading `./` is ignored and a trailing `/` means everything below that folder.
 */
function matchGlob(rel, glob) {
  const tokens = fold(glob).replace(/^\.\//, '').replace(/\/$/, '/**').match(/\*\*\/|\*\*|./gsu) ?? [];
  const chars = [...fold(rel)];
  let reached = new Uint8Array(chars.length + 1);
  reached[0] = 1;
  for (const token of tokens) reached = advance(token, chars, reached);
  return reached[chars.length] === 1;
}

const PER_ENDING = 'Write one pattern per ending, such as "src/**/*.ts" and "src/**/*.tsx"';

/** Why a pattern in `setting` can match no file, and what to write instead, or null. */
function explainPattern(glob, setting) {
  const explain = (why) => `${JSON.stringify(glob)} matches no file: ${why}`;
  if (/[{}]/.test(glob)) return explain(`braces are not read as a choice. ${PER_ENDING}. In place of a brace in a file name, write "?"`);
  if (glob.startsWith('!')) return explain('a leading "!" excludes nothing. List what is not UI under ui.exclude in config.json, without the "!"');
  if (setting !== 'ui.exclude' && glob === './') return explain('it is empty. Name a folder, such as "src/", or files');
  // Elsewhere a bracket is part of a name: app/[id]/page.tsx is an ordinary file.
  if (setting === 'ui.include' && /[.*]\[/.test(glob)) {
    return explain(`square brackets are not read as a choice. ${PER_ENDING}. In place of a bracket in a file name, write "?"`);
  }
  return null;
}

/** A path as one argument in a shell. Inside double quotes `$` and backticks would be read as its own. */
const quotedPath = (file) => (/[$`"]/.test(file) ? `'${file.replaceAll("'", "'\\''")}'` : `"${file}"`);

/** How to run the command line: `ux` is not on PATH, so messages name the script itself. */
function uxCommand(args) {
  const script = path.join(__dirname, '..', 'ux.cjs').split(path.sep).join('/');
  return `node "${script}" ${args}`;
}

/** The guide to the CI check, for messages. */
const CI_GUIDE = path.join(__dirname, '..', '..', 'docs', 'ci.md').split(path.sep).join('/');

module.exports = {
  CI_GUIDE, explainPattern, fileKeys, fileMatcher, findRoot, globsBehind, layout, matchGlob, pathKey, quotedPath, realPath, samePath,
  toRel, uxCommand,
};
