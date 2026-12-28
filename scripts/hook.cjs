#!/usr/bin/env node
'use strict';

// Runs for every prompt and every edit, in every project. So it answers at once where there is no
// project, and an error of its own never stops anything: it exits 0 with one line on stderr.

const { explainOldNode } = require('./lib/node-version.cjs');

const event = process.argv[2];
const oldNode = explainOldNode(process.versions.node);
if (oldNode) {
  answerInOldNode();
  return; // The rest cannot be loaded.
}

const path = require('node:path');

const EVENTS = [
  'session-start', 'user-prompt-submit', 'user-prompt-expansion', 'pre-tool-use', 'post-tool-use', 'subagent-start',
  'subagent-stop', 'pre-compact', 'stop',
];
/** The events with something to say where there is no project. */
const WITHOUT_PROJECT = ['user-prompt-submit', 'user-prompt-expansion'];

/** Says that the plugin does not work, where somebody relies on it. Every other event passes, as after any error. */
function answerInOldNode() {
  const say = (hookEventName, additionalContext) =>
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }));
  if (event === 'user-prompt-expansion') {
    say('UserPromptExpansion', `Nothing was recorded. ${oldNode}`);
  } else if (event === 'session-start') {
    let root = true; // A Node that cannot even look for the project says it everywhere.
    try {
      root = require('./lib/paths.cjs').findRoot(process.cwd());
    } catch (error) { /* Said below. */ }
    if (root) say('SessionStart', `${oldNode} Until then no edit is checked and no approval is recorded. Tell the user.`);
  } else {
    process.stderr.write(`ux-superpowers ${event}: ${oldNode}\n`);
  }
}

async function readInput() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (input === null || typeof input !== 'object') throw new Error('the input is not a JSON object');
  return input;
}

/**
 * The projects that an edit of this file touches, as {root, files}. The real path comes first, then the
 * path as it was typed when links make a difference: each of them can match other rules.
 */
function findPlaces(file, { findRoot, realPath, samePath, toRel }) {
  const places = [];
  for (const candidate of [realPath(file), file]) {
    const found = findRoot(candidate);
    if (!found) continue;
    // A project that is itself reached through a link is still the same project.
    const root = realPath(found);
    const inside = path.join(root, toRel(found, candidate));
    const known = places.find((place) => samePath(place.root, root));
    if (!known) places.push({ root, files: [inside] });
    else if (!known.files.some((other) => samePath(other, inside))) known.files.push(inside);
  }
  return places;
}

/** What to print: text as it is, anything else as JSON, null for nothing. */
async function main(event) {
  if (!EVENTS.includes(event)) throw new Error('unknown event');
  const input = await readInput();
  const paths = require('./lib/paths.cjs');
  const cwd = path.resolve(input.cwd || '');
  const tool = input.tool_input || {};
  const edited = tool.file_path || tool.notebook_path;
  const found = findPlaces(typeof edited === 'string' ? path.resolve(cwd, edited) : cwd, paths);
  if (!found.length && !WITHOUT_PROJECT.includes(event)) return null;

  const withConfig = (place) => {
    const { config, errors } = require('./lib/config.cjs').loadConfig(place.root);
    return { ...place, config, configErrors: errors };
  };
  const places = found.map(withConfig);
  const { root = null, config = null, configErrors = [] } = places[0] || {};
  // `places` is about the edited file, and empty for an event without one.
  const context = { root, config, configErrors, places: typeof edited === 'string' ? places : [], now: new Date() };
  return require(`./hooks/${event}.cjs`).handle(input, context);
}

process.stdout.on('error', () => {}); // Nobody reads the answer any more.
main(event).then((output) => {
  if (output) process.stdout.write(typeof output === 'string' ? output : JSON.stringify(output));
}).catch((error) => {
  process.stderr.write(`ux-superpowers ${event}: ${String((error && error.message) || error).replace(/\s+/g, ' ')}\n`);
});
