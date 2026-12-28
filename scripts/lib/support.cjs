'use strict';

const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, featureDir, loadFeature } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { layout, toRel, uxCommand } = require('./paths.cjs');
const { writeRecord } = require('./records.cjs');

// What the commands and the typed decisions share.

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

/** An error whose message is for the user. The command line exits with `exitCode`. */
const failure = (exitCode, message) => Object.assign(new Error(message), { exitCode });
/** A rule of the workflow is not met. */
const refusal = (message) => failure(1, message);
/** Wrong usage, or files that cannot be read. */
const misuse = (message) => failure(2, message);

const isBlank = (text) => typeof text !== 'string' || !text.trim();
// 256 is a multiple of 32, so every character is equally likely.
const randomChars = (length) => [...randomBytes(length)].map((byte) => ALPHABET[byte % ALPHABET.length]).join('');

const bullets = (lines, indent = '  ') => lines.map((line) => `${indent}- ${line}`);
const now = () => new Date().toISOString();

function assertOneOf(name, value, allowed) {
  if (!allowed.includes(value)) throw misuse(`${name} "${value}" is not known. Use one of ${allowed.join(', ')}`);
}

function requireOptions(options, names) {
  const missing = names.find((name) => (Array.isArray(options[name]) ? options[name].every(isBlank) : isBlank(options[name])));
  if (missing) throw misuse(`--${missing} is missing`);
}

function newId(kind, slug, taken) {
  for (;;) {
    const id = `${kind}-${slug}-${randomChars(4)}`;
    if (!taken.has(id)) return id;
  }
}

/** A record folder of a feature or of the project. */
const recordDir = (root, owner, folder) =>
  path.join(owner === PROJECT ? layout(root).project : featureDir(root, owner), folder);

/** The content of feature.json. Throws when the feature does not exist or the file cannot be used. */
function readFeature(root, slug) {
  const dir = featureDir(root, slug);
  if (!dir || !fs.existsSync(dir)) {
    throw misuse(`There is no feature "${slug}". See the features with: ${uxCommand('status')}`);
  }
  const { feature, invalid } = loadFeature(root, slug);
  if (feature) return feature;
  const file = toRel(root, path.join(dir, 'feature.json'));
  const problems = invalid.filter((problem) => problem.file === file).map(({ message }) => message);
  throw misuse(`The feature ${slug} cannot be used. Repair ${file}: ${problems.join('; ')}`);
}

/** Writes a record and returns its path relative to the root. */
function saveRecord(root, owner, folder, record) {
  const dir = recordDir(root, owner, folder);
  return toRel(root, path.join(dir, writeRecord(dir, record)));
}

/** What a checkpoint lacks besides a signature: derive.cjs says "request approval" where a decision settles it. */
const beyondSignature = (missing) => missing.filter((text) => !text.includes('request approval'));

/** True when an agent may approve this checkpoint. The foundation is not in the policy: it always needs a person. */
function isOpenToAgents(root, checkpoint) {
  const { config, errors } = loadConfig(root);
  return !errors.length && config.approvals[checkpoint] === 'agent';
}

module.exports = {
  assertOneOf, beyondSignature, bullets, isBlank, isOpenToAgents, misuse, newId, now, randomChars, readFeature, recordDir,
  refusal, requireOptions, saveRecord,
};
