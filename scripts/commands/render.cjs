'use strict';

const { isUtf8 } = require('node:buffer');
const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, featureDir, loadFeature, loadProject } = require('../lib/artifacts.cjs');
const { normalizeText } = require('../lib/hash.cjs');
const { layout, samePath, toRel, uxCommand } = require('../lib/paths.cjs');
const { writeWhole } = require('../lib/records.cjs');
const { NOTES, isGenerated, renderFlows, renderHandoff } = require('../lib/render.cjs');
const { misuse, readFeature } = require('../lib/support.cjs');
const { EMPTY_PLACE, newPage, putTokens } = require('../lib/system-page.cjs');

const HANDOFF_KINDS = ['AC', 'PCMP', 'API'];

/** What to do when the system refuses a file. Its own message has the absolute path, which does not belong in the output. */
function explainFileError(error, what, slug) {
  if (!error.syscall) throw error;
  return `${what} (${error.code}). Close the program that uses it and check its access rights, then run ${uxCommand(`render ${slug}`)} again`;
}

/** The text of a file, or null when it is not UTF-8: written back, it would lose its letters. */
function readUtf8(file) {
  const bytes = fs.readFileSync(file);
  // Text in UTF-16 can pass as UTF-8, but it is full of zeros.
  return isUtf8(bytes) && !bytes.includes(0) ? bytes.toString('utf8') : null;
}

/** The notes as { text, problem }. Without a file both are null. A link could bring a file from anywhere into the page. */
function readNotes(file, slug) {
  const refuse = (problem) => ({ text: null, problem: `handoff.md was not written: ${problem}` });
  try {
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat) return { text: null, problem: null };
    if (!stat.isFile()) return refuse(`${NOTES} is not a plain file. Put the text itself there`);
    const text = readUtf8(file);
    return text === null ? refuse(`${NOTES} is not UTF-8. Save it with that encoding`) : { text, problem: null };
  } catch (error) {
    return refuse(explainFileError(error, `${NOTES} could not be read`, slug));
  }
}

/** What to do about a page that somebody wrote by hand. */
function adviceFor(name, hasNotes) {
  if (name !== 'handoff.md') return 'Rename it, or delete it if nobody needs it';
  const rest = 'Leave out what the JSON files say';
  return hasNotes ? `Move what is decided or open in it into ${NOTES} and delete it. ${rest}` : `Rename it to ${NOTES}. ${rest}`;
}

const isListed = (root, documents, file) => documents.some((document) => samePath(path.join(root, document.path), file));

/** Why the page must not be written, or null. */
function explainRefusal({ root, name, file, documents, hasNotes }) {
  if (isListed(root, documents, file)) {
    return `${name} is listed in feature.json, so an approval covers it. Take it out of "documents": the JSON files are what is signed`;
  }
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile()) return `${name} is not a plain file. Move it away`;
  if (isGenerated(fs.readFileSync(file, 'utf8'))) return null;
  return `${name} was not written by ux render, so it was left as it is. ${adviceFor(name, hasNotes)}`;
}

/** Outside Windows a rename also replaces a page that is read-only, so that is asked first. */
function replacePage(file, text) {
  if (fs.existsSync(file)) fs.accessSync(file, fs.constants.W_OK);
  writeWhole(file, text);
}

/** Throws when a part of the nodes is missing, because a page without them would be wrong. */
function assertComplete({ nodes, invalid, duplicates }) {
  const list = [...nodes.values()];
  // A file with nodes in it was read. What else is wrong with it does not change the pages.
  const broken = invalid.filter(({ file }) => file.endsWith('.json') && !list.some((node) => node.file === file));
  const problems = [
    ...broken.map(({ file, message }) => `${file}: ${message}`), ...[...duplicates.keys()].map((id) => `${id} is defined more than once`),
  ];
  if (problems.length) throw misuse(`Nothing was written. Repair this first: ${problems.join('; ')}`);
}

/** The nodes of the feature as they stand in its files. */
function readNodes(root, slug) {
  const loaded = loadFeature(root, slug, { withProject: false });
  assertComplete(loaded);
  return [...loaded.nodes.values()].map(({ data }) => data);
}

/** Writes the tokens into system.html, and makes that page if there is none. What a person wrote on it stays. */
function renderSystem(root) {
  const loaded = loadProject(root);
  assertComplete(loaded);
  const file = path.join(layout(root).project, 'system.html');
  const name = toRel(root, file);
  const next = `See what the page does not show yet: ${uxCommand('lint project')}`;
  const refuse = (...lines) => ({ lines, exitCode: 1 });
  try {
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat && ![...loaded.nodes.values()].some(({ kind }) => ['TOK', 'CMP'].includes(kind))) {
      return [`There is no TOK and no CMP node, so ${name} was not written. Write tokens.json first`];
    }
    if (stat && !stat.isFile()) return refuse(`${name} is not a plain file. Move it away`);
    const text = stat ? readUtf8(file) : null;
    if (stat && text === null) return refuse(`${name} is not UTF-8. Save it with that encoding, then run ${uxCommand(`render ${PROJECT}`)} again`);
    const { page, problem } = stat ? putTokens(text, loaded.nodes) : { page: newPage(loaded.nodes) };
    if (problem) return refuse(`${name} ${problem}`, EMPTY_PLACE);
    if (page === text) return [`${name} is up to date`, next];
    replacePage(file, page);
    return [`Wrote ${name}`, next];
  } catch (error) {
    return refuse(explainFileError(error, `${name} could not be written`, PROJECT));
  }
}

/** The two pages as they would be written now, and what is known about their sources. Throws what readNodes throws. */
function preparePages(root, slug) {
  const nodes = readNodes(root, slug);
  const flows = nodes.filter(({ kind }) => kind === 'FLOW');
  const parts = nodes.filter(({ kind }) => HANDOFF_KINDS.includes(kind));
  const notes = readNotes(path.join(featureDir(root, slug), NOTES), slug);
  const hasNotes = notes.text !== null || notes.problem !== null;

  const pages = [
    { name: 'flows.md', isNeeded: flows.length > 0, missing: 'no FLOW node', write: () => renderFlows(slug, flows) },
    {
      name: 'handoff.md', isNeeded: parts.length > 0 || hasNotes, missing: `no ${HANDOFF_KINDS.join(', ')} node and no ${NOTES}`,
      problem: notes.problem, write: () => renderHandoff(slug, parts, notes.text ?? ''),
    },
  ];
  return { pages, hasNotes, hasParts: parts.length > 0 };
}

/**
 * The names of the pages that ux render wrote and that no longer say what the files say. Nobody knows it when a file cannot be read.
 * A page that is listed as a document is left out: ux render does not write it.
 */
function outdatedPages(root, slug) {
  try {
    const { documents } = readFeature(root, slug);
    return preparePages(root, slug).pages.filter(({ name, problem, write }) => {
      const file = path.join(featureDir(root, slug), name);
      if (problem || !fs.existsSync(file) || isListed(root, documents, file)) return false;
      const text = fs.readFileSync(file, 'utf8');
      return isGenerated(text) && normalizeText(text) !== normalizeText(write());
    }).map(({ name }) => name);
  } catch (error) {
    if (!error.exitCode && !error.syscall) throw error;
    return [];
  }
}

/** `ux render`: writes flows.md and handoff.md, or system.html for the project. The exit code is 1 when one of them could not be written. */
function renderCommand({ root, args: [slug] }) {
  if (slug === PROJECT) return renderSystem(root);
  const { documents } = readFeature(root, slug);
  const dir = featureDir(root, slug);
  const { pages, hasNotes, hasParts } = preparePages(root, slug);
  let exitCode = 0;
  const lines = pages.map(({ name, isNeeded, missing, problem, write }) => {
    const file = path.join(dir, name);
    let refusal = problem;
    try {
      if (!isNeeded && !fs.lstatSync(file, { throwIfNoEntry: false })) return `There is ${missing}, so ${name} was not written`;
      refusal ??= explainRefusal({ root, name, file, documents, hasNotes });
      if (!refusal) replacePage(file, write());
    } catch (error) {
      refusal = explainFileError(error, `${toRel(root, file)} could not be written`, slug);
    }
    if (refusal) exitCode = 1;
    return refusal ?? `Wrote ${toRel(root, file)}`;
  });
  if (!hasNotes && hasParts && !exitCode) {
    lines.push(`Next: write what is decided, what is open and who has to answer into ${NOTES}, then run ${uxCommand(`render ${slug}`)}`);
  }
  return { lines, exitCode };
}

module.exports = { outdatedPages, renderCommand };
