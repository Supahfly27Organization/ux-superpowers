'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { featureDir, loadFeature } = require('../lib/artifacts.cjs');
const { samePath, toRel, uxCommand } = require('../lib/paths.cjs');
const { NOTES, explainOpenEnd, isGenerated, renderFlows, renderHandoff } = require('../lib/render.cjs');
const { misuse, readFeature } = require('../lib/support.cjs');

const HANDOFF_KINDS = ['AC', 'PCMP', 'API'];

/** The text of the notes, or null when there are none. A link could bring a file from anywhere into the page. */
function readNotes(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile()) throw misuse(`Nothing was written: ${NOTES} is not a plain file. Put the text itself there`);
  return fs.readFileSync(file, 'utf8');
}

/** What to do about a page that somebody wrote by hand. */
function adviceFor(name, hasNotes) {
  if (name !== 'handoff.md') return 'Rename it, or delete it if nobody needs it';
  const rest = 'Leave out what the JSON files say';
  return hasNotes ? `Move what is decided or open in it into ${NOTES} and delete it. ${rest}` : `Rename it to ${NOTES}. ${rest}`;
}

/** Why the page must not be written, or null. */
function explainRefusal({ root, name, file, documents, hasNotes }) {
  if (documents.some((document) => samePath(path.join(root, document.path), file))) {
    return `${name} is listed in feature.json, so an approval covers it. Take it out of "documents": the JSON files are what is signed`;
  }
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile()) return `${name} is not a plain file. Move it away`;
  if (isGenerated(fs.readFileSync(file, 'utf8'))) return null;
  return `${name} was not written by ux render, so it was left as it is. ${adviceFor(name, hasNotes)}`;
}

/** The nodes of the feature. Throws when a part of them is missing, because a page without them would be wrong. */
function readNodes(root, slug) {
  const { nodes, invalid, duplicates } = loadFeature(root, slug, { withProject: false });
  const list = [...nodes.values()];
  // A file with nodes in it was read. What else is wrong with it does not change the pages.
  const broken = invalid.filter(({ file }) => file.endsWith('.json') && !list.some((node) => node.file === file));
  const problems = [
    ...broken.map(({ file, message }) => `${file}: ${message}`), ...[...duplicates.keys()].map((id) => `${id} is defined more than once`),
  ];
  if (problems.length) throw misuse(`Nothing was written. Repair this first: ${problems.join('; ')}`);
  return list.map(({ data }) => data);
}

/** `ux render`: writes flows.md and handoff.md. The exit code is 1 when one of them could not be written. */
function renderCommand({ root, args: [slug] }) {
  const { documents } = readFeature(root, slug);
  const dir = featureDir(root, slug);
  const nodes = readNodes(root, slug);
  const flows = nodes.filter(({ kind }) => kind === 'FLOW');
  const parts = nodes.filter(({ kind }) => HANDOFF_KINDS.includes(kind));
  const notes = readNotes(path.join(dir, NOTES));
  const openEnd = notes === null ? null : explainOpenEnd(notes.replaceAll('\r\n', '\n'));

  const pages = [
    { name: 'flows.md', isNeeded: flows.length > 0, missing: 'no FLOW node', write: () => renderFlows(slug, flows) },
    {
      name: 'handoff.md', isNeeded: parts.length > 0 || notes !== null, missing: `no ${HANDOFF_KINDS.join(', ')} node and no ${NOTES}`,
      problem: openEnd && `handoff.md was not written: ${NOTES} opens ${openEnd} that never ends. Close it`,
      write: () => renderHandoff(slug, parts, notes ?? ''),
    },
  ];
  let exitCode = 0;
  const lines = pages.map(({ name, isNeeded, missing, problem, write }) => {
    const file = path.join(dir, name);
    if (!isNeeded && !fs.lstatSync(file, { throwIfNoEntry: false })) return `There is ${missing}, so ${name} was not written`;
    const refusal = problem || explainRefusal({ root, name, file, documents, hasNotes: notes !== null });
    if (refusal) {
      exitCode = 1;
      return refusal;
    }
    fs.writeFileSync(file, write());
    return `Wrote ${toRel(root, file)}`;
  });
  if (notes === null && parts.length && !exitCode) {
    lines.push(`Next: write what is decided, what is open and who has to answer into ${NOTES}, then run ${uxCommand(`render ${slug}`)}`);
  }
  return { lines, exitCode };
}

module.exports = { renderCommand };
