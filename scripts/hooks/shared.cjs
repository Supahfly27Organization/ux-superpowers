'use strict';

const path = require('node:path');
const { PROJECT, contentFiles, featureSlugs, loadFeature } = require('../lib/artifacts.cjs');
const { deriveFeature } = require('../lib/derive.cjs');
const { isSettled } = require('../lib/gates.cjs');
const { fileMatcher, layout, samePath, uxCommand } = require('../lib/paths.cjs');
const { cleanText } = require('../lib/text.cjs');
const featureSchema = require('../../schemas/feature.schema.json');

const isOpen = (checkpoint) => !isSettled(checkpoint);

// ---- Text for Claude. What comes from the project is quoted, so that it cannot speak for the plugin.

/** Text from project files as a quotation that it cannot end by itself. */
const quote = (text, limit) => `"${cleanText(text, limit).replaceAll('"', "'")}"`;

/** A name or ID from the disk: as it is when it is only a word, else as a quotation. */
const nameOf = (text) => (/^[\w-]{1,80}$/.test(text) ? text : quote(text, 80));

const SLUG = new RegExp(featureSchema.properties.slug.pattern);
/** The name of a feature for use in a command, or null when it could do something else there. */
const safeOwner = (owner) => (owner === PROJECT || SLUG.test(owner) ? owner : null);

/** The command that shows the details of a feature, or of everything when its name is unsafe. */
const statusCommand = (owner) => uxCommand(safeOwner(owner) ? `status ${owner}` : 'status');

/** The first items, and how many more there are. */
function listOf(items, max = 8) {
  const shown = items.slice(0, max).join(', ');
  return items.length > max ? `${shown} and ${items.length - max} more` : shown;
}

const addContext = (hookEventName, additionalContext) => ({ hookSpecificOutput: { hookEventName, additionalContext } });

// ---- Files

/** The features for a text or a comparison that is still of use when their folder cannot be read. */
function readableSlugs(root) {
  try {
    return featureSlugs(root);
  } catch {
    return [];
  }
}

/**
 * The feature, as its folder is spelled on disk, or "project" that a file belongs to, and the path in
 * its folder. Null for a file elsewhere.
 */
function placeOf(root, rel) {
  const match = /^docs\/ux-superpowers\/(?:features\/([^/]+)|project)\/(.+)$/is.exec(rel);
  if (!match) return null;
  const [, typed, inside] = match;
  const { features } = layout(root);
  const isTyped = (slug) => samePath(path.join(features, slug), path.join(features, typed));
  return { owner: typed === undefined ? PROJECT : readableSlugs(root).find(isTyped) ?? typed, inside };
}

/** The record folder that holds the file, or null. */
const recordFolder = (root, rel) =>
  /^(decisions|evidence|findings)\//i.exec(placeOf(root, rel)?.inside ?? '')?.[1].toLowerCase() ?? null;

const ASK_TO_REMOVE = 'No hook or command repairs a file between the records: a person has to remove it.';

/** Those of the nodes that the file defines or, for a prototype or wireframe, whose content is in it. */
function nodesOfFile(root, nodes, absPath) {
  const isFile = fileMatcher(root, absPath);
  return nodes.filter((node) => [node.file, ...contentFiles(node)].some(isFile));
}

/**
 * The features whose own work a classified UI file is. A redesign that only claims a listed
 * component is not one of them. A caller that asks often passes `nodesOf`, which remembers what it read.
 */
function ownersOf(root, { kind, features, components }, nodesOf = (name) => loadFeature(root, name).nodes) {
  if (kind === 'feature') return features;
  if (kind !== 'component') return [];
  return features.filter((name) => {
    const nodes = nodesOf(name);
    return components.some((id) => nodes.get(id)?.scope === 'feature');
  });
}

// ---- Status

/** The status of those features whose checkpoint "verified" is open. */
const unverified = (root, names) =>
  names.map((name) => deriveFeature(root, name)).filter(({ checkpoints }) => isOpen(checkpoints.verified));

/** What features from unverified() lack, and the next command on a line of its own. */
function describeUnverified([first, ...others]) {
  const more = others.length ? ` The same goes for ${listOf(others.map(({ feature }) => nameOf(feature)))}.` : '';
  return `The feature ${nameOf(first.feature)} has not passed the checkpoint verified: `
    + `${quote(first.checkpoints.verified.missing[0])}.${more}\n`
    + `Next: ${others.length ? uxCommand('status') : statusCommand(first.feature)}`;
}

module.exports = {
  ASK_TO_REMOVE, addContext, describeUnverified, isOpen, listOf, nameOf, nodesOfFile, ownersOf, placeOf, quote, recordFolder,
  readableSlugs, safeOwner, statusCommand, unverified,
};
