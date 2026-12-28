#!/usr/bin/env node
'use strict';

// Runs for every prompt and every edit, in every project. So it answers at once where there is no
// project, and an error of its own never stops anything: it exits 0 with one line on stderr.

const path = require('node:path');

const EVENTS = [
  'session-start', 'user-prompt-submit', 'user-prompt-expansion', 'pre-tool-use', 'post-tool-use', 'pre-compact', 'stop',
];
/** The only event with something to say where there is no project. */
const WITHOUT_PROJECT = 'user-prompt-submit';

async function readInput() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (input === null || typeof input !== 'object') throw new Error('the input is not a JSON object');
  return input;
}

/** The absolute path of the file that a tool edits, or null. */
function editedFile({ cwd, tool_input: tool }) {
  const file = tool?.file_path ?? tool?.notebook_path;
  return typeof file === 'string' ? path.resolve(cwd ?? '', file) : null;
}

/** What to print: text as it is, anything else as JSON, null for nothing. */
async function main(event) {
  if (!EVENTS.includes(event)) throw new Error('unknown event');
  const input = await readInput();
  const file = editedFile(input);
  const { findRoot } = require('./lib/paths.cjs');
  const root = findRoot(file ?? input.cwd ?? process.cwd());
  if (!root && event !== WITHOUT_PROJECT) return null;
  const { config, errors } = root ? require('./lib/config.cjs').loadConfig(root) : { config: null, errors: [] };
  return require(`./hooks/${event}.cjs`).handle(input, { root, config, configErrors: errors, file, now: new Date() });
}

const event = process.argv[2];
process.stdout.on('error', () => {}); // Nobody reads the answer any more.
main(event).then((output) => {
  if (output) process.stdout.write(typeof output === 'string' ? output : JSON.stringify(output));
}).catch((error) => {
  process.stderr.write(`ux-superpowers ${event}: ${String(error?.message ?? error).replace(/\s+/g, ' ')}\n`);
});
