'use strict';

const { PROJECT } = require('../lib/artifacts.cjs');
const { describeProblem, isError, lint } = require('../lib/lint.cjs');
const { fileMatcher, uxCommand } = require('../lib/paths.cjs');
const { isFirstForFile } = require('../lib/session.cjs');
const { listOf, nameOf, placeOf, quote, safeOwner } = require('./shared.cjs');

/** How many errors the note shows. The command shows all. */
const MAX_SHOWN = 3;
/** When no further feature is looked at, well before the time limit of the hook. */
const MAX_MS = 2000;

/** The features whose components list this file, and "project" for a shared component. */
function listingOwners(root, nodes, isFile) {
  const listing = nodes.filter(({ kind, data }) => kind === 'PCMP' && (data.files ?? []).some(isFile));
  return [...new Set(listing.map(({ scope, file }) => (scope === 'project' ? PROJECT : placeOf(root, file)?.owner)).filter(Boolean))];
}

/** The errors of the quick rules in this file, each once, and the owners that have them. A rule that fails gets one line on stderr. */
function findErrors(root, owners, isFile) {
  const end = Date.now() + MAX_MS;
  const found = new Map();
  const having = [];
  const failed = new Set();
  const onFailure = (problem) => failed.add(describeProblem(problem));
  for (const owner of owners) {
    if (Date.now() >= end) break;
    const errors = lint(root, owner, { isFile, onFailure }).filter((problem) => isError(problem) && problem.file && isFile(problem.file));
    if (errors.length) having.push(owner);
    for (const { rule, line, message } of errors) found.set(JSON.stringify([rule, line, message]), { line, message });
  }
  for (const text of failed) process.stderr.write(`ux-superpowers post-tool-use: ${text}\n`);
  return { errors: [...found.values()].sort((a, b) => (a.line ?? 0) - (b.line ?? 0)), having };
}

const lintCommand = (owner) => uxCommand(`lint ${safeOwner(owner) ?? '<feature>'}`);

/**
 * What the quick rules of `ux lint` find wrong in a file of a component after an edit, or null. Only errors: a note is doubtful, and
 * Claude would change what is right. Each content of the file is told once in the project, whoever wrote it. `nodes` are those of all features.
 */
function describeErrors(root, file, { rel, sha256, nodes }) {
  const isFile = fileMatcher(root, file);
  const owners = listingOwners(root, nodes, isFile);
  if (!owners.length) return null;
  const { errors, having } = findErrors(root, owners, isFile);
  if (!errors.length || !isFirstForFile(root, file, `lint ${sha256}`)) return null;
  const more = errors.length - MAX_SHOWN;
  return [
    `${quote(rel)} has ${errors.length} error${errors.length > 1 ? 's' : ''} in a quick check, as part of ${listOf(having.map(nameOf), MAX_SHOWN)}:`,
    ...errors.slice(0, MAX_SHOWN).map(({ line, message }) => `- ${line ? `line ${line}: ` : ''}${quote(message, 250)}`),
    ...(more > 0 ? [`- and ${more} more`] : []),
    `Text sizes and typefaces are left out here: ${lintCommand(having[0])}`,
    'Correct what your change brought in. What was there before you only report, unless it is your task.',
  ].join('\n');
}

module.exports = { describeErrors };
