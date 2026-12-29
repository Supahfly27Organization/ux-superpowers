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

/**
 * True for the error about a path that does not exist. A file in the place of one of its folders is ENOENT on
 * Windows and ENOTDIR elsewhere, and on every system when that folder itself is listed.
 */
const isMissing = (error) => ['ENOENT', 'ENOTDIR'].includes(error.code);

/** True when something has this name, also a link that leads nowhere. */
function isThere(absPath) {
  try {
    return Boolean(fs.lstatSync(absPath));
  } catch {
    return false;
  }
}

/**
 * What stands in the way at the first of these folders that is not one or cannot be opened, as {path, why}. Null
 * when all of them can be used, and when one does not exist: then nothing is at the ones below it either. `folders` go from the
 * outside in. This tells a folder that somebody deleted from a file or a dead link in its place.
 */
function findObstacle(folders) {
  for (const folder of folders) {
    try {
      if (!fs.statSync(folder).isDirectory()) return { path: folder, why: 'is not a folder' };
      fs.accessSync(folder, fs.constants.R_OK | fs.constants.X_OK); // stat only needs the folder around it.
    } catch (error) {
      if (!isMissing(error)) return { path: folder, why: cannotRead(error) };
      return isThere(folder) ? { path: folder, why: 'is a link that leads nowhere' } : null;
    }
  }
  return null;
}

/** What to say about a file or folder that exists, to follow its name. */
const cannotRead = (error) => `cannot be read (${error.code ?? error.message})`;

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
 * The folders that a glob starts with, when they lead through a link: `typed` as the glob names them,
 * `real` for the place behind the link and `rest` for the rest of the glob. Null when there is no link.
 */
function linkIn(root, glob) {
  const text = glob.replace(/^\.\//, '');
  const [fixed] = text.split(/[*?]/, 1);
  const end = fixed === text && !text.endsWith('/') ? text.length : fixed.lastIndexOf('/');
  if (end <= 0) return null;
  const typed = text.slice(0, end);
  const real = toRel(realPath(path.resolve(root)), realPath(path.resolve(root, typed)));
  return fold(real) === fold(typed) ? null : { typed, real, rest: text.slice(end) };
}

/**
 * The glob and, when the folders that it starts with lead through a link, the glob for the place behind
 * it. Git knows a file only by that place.
 */
function globsBehind(root, glob) {
  const link = linkIn(root, glob);
  return link ? [glob, (link.real + link.rest).replace(/^\//, '')] : [glob];
}

/**
 * A function that gives all names of a project-relative path behind links: the path itself, and the names
 * that it has when it is reached through the links that these globs start with.
 */
function namesThrough(root, globs) {
  const links = globs.flatMap((glob) => linkIn(root, glob) ?? []);
  return (rel) => [rel, ...links.flatMap(({ typed, real }) => {
    if (fold(rel) !== fold(real) && real && !fold(rel).startsWith(`${fold(real)}/`)) return [];
    const below = rel.split('/').slice(real ? real.split('/').length : 0);
    return [[typed, ...below].join('/')];
  })];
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

/** Folders that a wildcard does not enter when the files of a project are searched. */
const SKIPPED_FOLDERS = new Set(['.git', '.ux-superpowers', 'node_modules']);

/**
 * The files below the root that match, as they are spelled on disk, one at a time, so a caller can stop
 * at the first. Leading folders without a wildcard are not searched.
 */
function* findFiles(root, glob) {
  const parts = glob.split(path.sep).join('/').replace(/^\.\//, '').replace(/\/$/, '/**').split('/');
  const wild = parts.findIndex((part) => /[*?]/.test(part));
  const fixed = wild < 0 ? parts.length - 1 : wild;
  const isDeep = parts.some((part) => part.includes('**'));
  function* walk(folder, depth) {
    for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
      const rel = folder ? `${folder}/${entry.name}` : entry.name;
      const isLink = entry.isSymbolicLink();
      const leads = depth < fixed && matchGlob(rel, parts.slice(0, depth + 1).join('/'));
      // Where such a link leads does not matter, so a broken one elsewhere stops nothing.
      if (isLink && !leads && !matchGlob(rel, glob)) continue;
      const target = isLink ? fs.statSync(path.join(root, rel), { throwIfNoEntry: false }) : entry;
      if (target?.isFile() && matchGlob(rel, glob)) yield rel;
      if (!target?.isDirectory()) continue;
      const isOnPath = depth < fixed
        ? leads
        // Links are not followed here, because they can lead back to a folder above.
        : !isLink && !SKIPPED_FOLDERS.has(entry.name) && (isDeep || depth < parts.length - 1);
      if (isOnPath) yield* walk(rel, depth + 1);
    }
  }
  yield* walk('', 0);
}

/** The globs that match none of the files. Reads no further once each of them has matched. */
function unmatchedGlobs(globs, files) {
  const left = new Set(globs);
  for (const file of files) {
    for (const glob of left) if (matchGlob(file, glob)) left.delete(glob);
    if (!left.size) break;
  }
  return [...left];
}

/** The folder with the plugin's own documents. They are never UI. */
const DOCUMENTS = 'docs/ux-superpowers';

/** The files that can be UI. */
function* withoutDocuments(files) {
  for (const file of files) if (!matchGlob(file, `${DOCUMENTS}/**`)) yield file;
}

/**
 * The entries of ui.include that match no file that can be UI, neither as written nor behind links.
 * `filesFor(glob)` gives the files to look through.
 */
function unmatchedEntries(root, entries, filesFor) {
  return entries.filter((entry) =>
    globsBehind(root, entry).every((glob) => unmatchedGlobs([glob], withoutDocuments(filesFor(glob))).length));
}

const PER_ENDING = 'Write one pattern per ending, such as "src/**/*.ts" and "src/**/*.tsx"';

const matchesNone = (glob, why) => `${JSON.stringify(glob)} matches no file: ${why}`;

/** Why a pattern makes its file invalid, because it can match no file, or null. */
function refusedPattern(glob, setting) {
  const explain = (why) => matchesNone(glob, why);
  if (/[{}]/.test(glob)) return explain(`braces are not read as a choice. ${PER_ENDING}. In place of a brace in a file name, write "?"`);
  if (glob.startsWith('!')) return explain('a leading "!" excludes nothing. List what is not UI under ui.exclude in config.json, without the "!"');
  if (setting !== 'ui.exclude' && glob === './') return explain('it is empty. Name a folder, such as "src/", or files');
  // Elsewhere a bracket is part of a name: app/[id]/page.tsx is an ordinary file.
  if (setting === 'ui.include' && /[.*]\[/.test(glob)) {
    return explain(`square brackets are not read as a choice. ${PER_ENDING}. In place of a bracket in a file name, write "?"`);
  }
  return null;
}

/** A name without a wildcard, an ending or a closing "/": a folder, or a file without an ending. */
const isBareName = (glob) => !/[*?]|\/$/.test(glob) && !path.posix.extname(glob);

/** What to write for an entry that began with "/", so that the next run finds nothing left to say. */
function withoutSlash(rest) {
  if (rest === '' || rest === '.') return '"**"';
  if (!isBareName(rest)) return JSON.stringify(rest);
  return `${JSON.stringify(rest)} for a file, ${JSON.stringify(`${rest}/**`)} for a folder`;
}

/**
 * What looks wrong in an entry of ui.include. These do not make config.json invalid: a name without a
 * wildcard can be a file, so this counts only for an entry that matched nothing.
 */
function doubtfulEntry(glob) {
  const explain = (why) => matchesNone(glob, why);
  if (`${fold(glob).replace(/^(?:\.?\/)+/, '')}/`.startsWith(`${DOCUMENTS}/`)) {
    return explain(`what is in ${DOCUMENTS}/ never counts as UI, because it belongs to this plugin. Take the entry out`);
  }
  if (path.sep === '/' && glob.includes('\\')) return explain('a backslash is part of a name here. Use "/" between folders');
  if (glob.startsWith('/')) {
    return explain('it is matched against the path from the project folder. Write it without the leading "/": '
      + withoutSlash(glob.replace(/^\/+/, '')));
  }
  if (glob === '.') return explain('it names no file. Write "**" for every file, or name a folder, such as "src/**"');
  if (!isBareName(glob)) return null;
  return explain(`no file has this name. For a folder, write ${JSON.stringify(`${glob}/**`)}`);
}

/**
 * Why a pattern in `setting` can match no file, and what to write instead, or null. What it says about
 * an entry of ui.include can also be a hint that holds only if the entry matched nothing: "src" may be a file.
 */
function explainPattern(glob, setting) {
  return refusedPattern(glob, setting) ?? (setting === 'ui.include' ? doubtfulEntry(glob) : null);
}

/** What to say about an entry of ui.include that matches no file. */
function describeUnmatched(glob) {
  return `ui.include ${explainPattern(glob, 'ui.include') ?? `${JSON.stringify(glob)} matches no file yet, so it checks `
    + 'nothing until there is one. If it should match by now, correct it'}`;
}

/** A path as one argument in a shell. Inside double quotes `$` and backticks would be read as its own. */
const quotedPath = (file) => (/[$`"]/.test(file) ? `'${file.replaceAll("'", "'\\''")}'` : `"${file}"`);

/** How to run the command line: `ux` is not on PATH, so messages name the script itself. */
function uxCommand(args) {
  const script = path.join(__dirname, '..', 'ux.cjs').split(path.sep).join('/');
  return `node "${script}" ${args}`;
}

const inPlugin = (rel) => path.join(__dirname, '..', '..', rel).split(path.sep).join('/');

/** The guide to the CI check, for messages. */
const CI_GUIDE = inPlugin('docs/ci.md');
/** The rule for when to stop reviewing, for messages. */
const REVIEW_ROUNDS = inPlugin('skills/orchestration/using-ux-superpowers/references/review-rounds.md');

module.exports = {
  cannotRead, findObstacle,
  CI_GUIDE, REVIEW_ROUNDS, describeUnmatched, explainPattern, fileKeys, fileMatcher, findFiles, findRoot, globsBehind, layout, matchGlob,
  isMissing, namesThrough, pathKey, quotedPath, realPath, refusedPattern, samePath, toRel, unmatchedEntries, unmatchedGlobs, uxCommand,
};
