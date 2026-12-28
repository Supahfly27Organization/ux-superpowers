#!/usr/bin/env node
'use strict';

// Runs for every prompt and every edit, in every project. So it answers at once where there is no
// project, and an error of its own never stops anything: it exits 0 with one line on stderr.

const fs = require('node:fs');
const path = require('node:path');

const EVENTS = [
  'session-start', 'user-prompt-submit', 'user-prompt-expansion', 'pre-tool-use', 'post-tool-use', 'subagent-start',
  'pre-compact', 'stop',
];
/** The events with something to say where there is no project. */
const WITHOUT_PROJECT = ['user-prompt-submit', 'user-prompt-expansion'];

async function readInput() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (input === null || typeof input !== 'object') throw new Error('the input is not a JSON object');
  return input;
}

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

/** The project of a path, as {root, file}, or null. */
function locate(file, findRoot) {
  const root = findRoot(file);
  return root && { root, file };
}

/** What to print: text as it is, anything else as JSON, null for nothing. */
async function main(event) {
  if (!EVENTS.includes(event)) throw new Error('unknown event');
  const input = await readInput();
  const { findRoot } = require('./lib/paths.cjs');
  const cwd = path.resolve(input.cwd ?? '');
  const edited = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  const file = typeof edited === 'string' ? path.resolve(cwd, edited) : null;

  // As it was typed, a path can still name a record folder that is itself a link to somewhere else.
  const typed = locate(file ?? cwd, findRoot);
  const { root, file: real } = locate(realPath(file ?? cwd), findRoot) ?? typed ?? { root: null };
  if (!root && !WITHOUT_PROJECT.includes(event)) return null;
  const { config, errors } = root ? require('./lib/config.cjs').loadConfig(root) : { config: null, errors: [] };
  const context = { root, config, configErrors: errors, file: file && real, typed: file && typed, now: new Date() };
  return require(`./hooks/${event}.cjs`).handle(input, context);
}

const event = process.argv[2];
process.stdout.on('error', () => {}); // Nobody reads the answer any more.
main(event).then((output) => {
  if (output) process.stdout.write(typeof output === 'string' ? output : JSON.stringify(output));
}).catch((error) => {
  process.stderr.write(`ux-superpowers ${event}: ${String(error?.message ?? error).replace(/\s+/g, ' ')}\n`);
});
