'use strict';

const path = require('node:path');
const { PROJECT } = require('../lib/artifacts.cjs');
const { deriveFeature } = require('../lib/derive.cjs');
const { typeOf } = require('../lib/gates.cjs');
const { samePath, uxCommand } = require('../lib/paths.cjs');

const SETTLED = ['passed', 'waived', 'not-applicable'];
const isOpen = ({ status }) => !SETTLED.includes(status);

/**
 * Text from project files goes into Claude's context through this. On one line and cut, it cannot
 * look like a message of its own.
 */
function oneLine(text, max = 300) {
  const line = String(text).replace(/[\s\p{C}]+/gu, ' ').trim();
  // Cutting can split a character in two, which the API refuses.
  return line.length > max ? `${line.slice(0, max - 1).toWellFormed()}…` : line;
}

/** Text from project files as a quotation that it cannot end by itself. */
const quote = (text, max) => `"${oneLine(text, max).replaceAll('"', "'")}"`;

/** The first items, and how many more there are. */
function listOf(items, max = 8) {
  const shown = items.slice(0, max).join(', ');
  return items.length > max ? `${shown} and ${items.length - max} more` : shown;
}

const addContext = (hookEventName, additionalContext) => ({ hookSpecificOutput: { hookEventName, additionalContext } });

/** The owner, a feature folder or "project", and the path in its folder. Null for a file elsewhere. */
function placeOf(rel) {
  const match = /^docs\/ux-superpowers\/(?:features\/([^/]+)|project)\/(.+)$/is.exec(rel);
  return match && { owner: match[1] ?? PROJECT, inside: match[2] };
}

/** True when the file defines the node or, for a prototype, is one of its files. */
function holdsFile(root, node, absPath) {
  const files = [node.file, ...(typeOf(node) === 'PROTO' ? node.data.files ?? [] : [])];
  return files.some((file) => samePath(path.resolve(root, file), absPath));
}

/** The status of those features whose checkpoint "verified" is open. */
const unverified = (root, names) =>
  names.map((name) => deriveFeature(root, name)).filter(({ checkpoints }) => isOpen(checkpoints.verified));

/** One line about features from unverified(). */
function describeUnverified([first, ...others]) {
  const name = oneLine(first.feature, 80);
  const more = others.length ? ` The same goes for ${listOf(others.map(({ feature }) => oneLine(feature, 80)))}.` : '';
  return `The feature ${name} has not passed the checkpoint verified: ${oneLine(first.checkpoints.verified.missing[0])}.${more} `
    + `Details: ${uxCommand(others.length ? 'status' : `status ${name}`)}`;
}

module.exports = { addContext, describeUnverified, holdsFile, isOpen, listOf, oneLine, placeOf, quote, unverified };
