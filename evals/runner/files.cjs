'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { hashFile, sha256 } = require('../../scripts/lib/hash.cjs');

// Folders and files of the evaluation: copying, listing and comparing them.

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
/** The hash of each file. Line ends do not count, so that a checkout on Windows gives the same. */
const hashFolder = (top) => Object.fromEntries(listFiles(top).map((rel) => [rel, hashFile(path.join(top, rel))]));
const hashOfAll = (hashes) => sha256(Object.entries(hashes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([rel, hash]) => `${rel} ${hash}`).join('\n'));

/** What an agent changed in its folder, by the hashes from before: {changed: [path], removed: [path]}. */
function compareFolder(top, before) {
  const now = hashFolder(top);
  return {
    changed: Object.keys(now).filter((rel) => now[rel] !== before[rel]),
    removed: Object.keys(before).filter((rel) => !Object.hasOwn(now, rel)),
  };
}

/** Runs a program and waits for it. Gives {exit, out}. It never goes through a shell. */
function runNode(args, { cwd, env = {}, timeout = 180_000 }) {
  const { status, stdout, stderr, error } = spawnSync(process.execPath, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  return { exit: status ?? 1, out: `${stdout ?? ''}${stderr ?? ''}${error ? String(error.message) : ''}` };
}

module.exports = { EVALS, LIMITS, NOT_A_RESULT, REPOSITORY, compareFolder, copyFolder, hashFolder, hashOfAll, listFiles, readJson, runNode, writeFile };
