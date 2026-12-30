'use strict';

const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Folders and files of the evaluation: copying, listing, hashing and comparing them. Nothing here comes from scripts/ of the plugin: that is
// what is measured, and it goes on changing. A test sees to it that no file of the runner loads anything from there.

const EVALS = path.join(__dirname, '..');
const REPOSITORY = path.join(EVALS, '..');
/** Made by tools, or a copy of something. Nobody grades them. */
const NOT_A_RESULT = /(?:^|\/)(?:node_modules|dist|\.git|\.vite|\.ux-superpowers|test-results|playwright-report|blob-report|coverage)(?:\/|$)|\.tsbuildinfo$|(?:^|\/)package-lock\.json$/;
const LIMITS = { files: 400, file: 300_000 };

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
function writeFile(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' || Buffer.isBuffer(content) ? content : `${JSON.stringify(content, null, 2)}\n`);
}

/** A mistake of whoever calls the runner. Its message says what to do, so no stack is shown. */
const stop = (message) => Object.assign(new Error(message), { isExpected: true });

/** The place of a stored path in a folder. Only a path as listFiles() gives it is taken, so that a changed file of results reaches nothing else. */
function placeIn(root, rel) {
  const place = path.resolve(root, rel);
  const inside = path.relative(root, place);
  if (!rel || path.isAbsolute(inside) || inside.split(path.sep)[0] === '..' || inside.replaceAll(path.sep, '/') !== rel) {
    throw stop(`${JSON.stringify(rel)} is no plain path in the folder. Look at the stored file that names it: nothing was written there`);
  }
  return place;
}

const sha256 = (input) => createHash('sha256').update(input).digest('hex');
/** The hash of a file. Line ends and spaces at the end of a line do not count, so that a checkout on Windows gives the same. */
const hashBuffer = (buf) => sha256(buf.includes(0) ? buf : buf.toString('utf8').replace(/^\uFEFF/, '').normalize('NFC').split('\n').map((line) => line.trimEnd()).join('\n'));
/** JSON with the keys in a fixed order, so that equal values give equal text. */
const canonicalJson = (value) => JSON.stringify(value, (key, item) => (item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1))) : item));

/** The files below a folder, as paths with "/", in order. */
function listFiles(top, folder = '') {
  const entries = fs.readdirSync(path.join(top, folder), { withFileTypes: true });
  return entries.flatMap((entry) => {
    const rel = folder ? `${folder}/${entry.name}` : entry.name;
    if (NOT_A_RESULT.test(rel)) return [];
    return entry.isDirectory() ? listFiles(top, rel) : entry.isFile() ? [rel] : [];
  }).sort();
}

const copyFolder = (from, to) => { for (const rel of listFiles(from)) writeFile(path.join(to, rel), fs.readFileSync(path.join(from, rel))); };

// Many texts in one file, as {path: [line, ...]}. Paths of the plugin inside of paths of this evaluation are too long for a clone on Windows.
const packTexts = (texts) => Object.fromEntries(Object.entries(texts).map(([rel, text]) => [rel, text.split('\n')]));
const unpackTexts = (packed) => Object.fromEntries(Object.entries(packed).map(([rel, lines]) => [rel, lines.join('\n')]));

/** The hash of each file below a folder. */
const hashFolder = (top) => Object.fromEntries(listFiles(top).map((rel) => [rel, hashBuffer(fs.readFileSync(path.join(top, rel)))]));
const hashOfAll = (hashes) => sha256(Object.entries(hashes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([rel, hash]) => `${rel} ${hash}`).join('\n'));

/** What an agent changed in its folder, by the hashes from before: {changed: [path], added: [path], removed: [path]}. `changed` holds the new ones too. */
function compareFolder(top, before) {
  const now = hashFolder(top);
  return {
    changed: Object.keys(now).filter((rel) => now[rel] !== before[rel]),
    added: Object.keys(now).filter((rel) => !Object.hasOwn(before, rel)),
    removed: Object.keys(before).filter((rel) => !Object.hasOwn(now, rel)),
  };
}

/** Runs a program and waits for it. Gives {exit, out}. It never goes through a shell. */
function runNode(args, { cwd, env = {}, timeout = 180_000 }) {
  const { status, stdout, stderr, error } = spawnSync(process.execPath, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  return { exit: status ?? 1, out: `${stdout ?? ''}${stderr ?? ''}${error ? String(error.message) : ''}` };
}

module.exports = { EVALS, LIMITS, NOT_A_RESULT, REPOSITORY, canonicalJson, compareFolder, copyFolder, hashBuffer, hashFolder, hashOfAll, listFiles, packTexts, placeIn, readJson, runNode, sha256, stop, unpackTexts, writeFile };
