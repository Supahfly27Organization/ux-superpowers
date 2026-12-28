'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, loadFeature, loadProject, resolveProjectFile } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { cleanText } = require('./text.cjs');

/** Every .cjs file here is a rule. */
const RULES = path.join(__dirname, 'lint');

const isError = ({ severity }) => severity === 'error';

/** The text of a file given relative to the root. Null when it is outside the root or cannot be read. */
function readText(root, rel) {
  try {
    return fs.readFileSync(resolveProjectFile(root, rel), 'utf8');
  } catch {
    return null;
  }
}

/** The problems that one rule finds. A rule that fails is a problem itself, so that the others still run. */
function runRule(file, context) {
  let name = path.basename(file, '.cjs');
  try {
    const { rule, check } = require(file);
    name = rule ?? name;
    return [...check(context)];
  } catch (error) {
    // Further lines hold paths of this computer.
    const [reason] = String(error?.message ?? error).split('\n');
    return [{ rule: name, id: null, file: null, message: `The rule could not run: ${reason}`, severity: 'error' }];
  }
}

/**
 * What the rules find in a feature, or in the shared files for "project", as
 * [{rule, id, file, message, severity: "error" | "note"}]. `id` is a node and `file` its file; both can be null.
 *
 * To add a rule, add a file to the folder `lint`. It exports {rule, check(context)}: its name, and a
 * function that returns such problems. The context is {root, slug, changeType, nodes, config, readText}:
 * - `slug`: the feature, or "project"
 * - `nodes`: a Map of the nodes of the feature and of the project, by ID; `scope` tells them apart
 * - `readText(rel)`: the text of a project file, or null
 */
function lint(root, slug, { folder = RULES } = {}) {
  const { changeType, nodes, invalid } = slug === PROJECT ? loadProject(root) : loadFeature(root, slug);
  const { config } = loadConfig(root);
  const context = { root, slug, changeType, nodes, config, readText: (rel) => readText(root, rel) };
  const files = fs.readdirSync(folder).filter((name) => name.endsWith('.cjs')).sort();
  return [
    // No rule sees what is in these files.
    ...invalid.map(({ file, message }) => ({ rule: 'files', id: null, file, message, severity: 'error' })),
    ...files.flatMap((name) => runRule(path.join(folder, name), context)),
  ];
}

/** One line about a problem. */
function describeProblem({ rule, id, file, message }) {
  const place = [id, file].filter(Boolean).map((text) => cleanText(text)).join(' in ');
  return `${cleanText(rule)}: ${place ? `${place}: ` : ''}${cleanText(message, 600)}`;
}

module.exports = { describeProblem, isError, lint };
