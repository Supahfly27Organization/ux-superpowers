'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { featureDir, hashProjectFile, loadFeature, loadProject } = require('./artifacts.cjs');
const { layout, samePath } = require('./paths.cjs');

// The files that these nodes list are part of what a reviewer judges.
const LISTS_FILES = ['PROTO', 'PCMP'];
// What coversFor puts before the path of a file that it covers besides nodes.
const FILE_PREFIX = 'file:';

/** Creates the local folder with a .gitignore that keeps all of it out of git. */
function ensureLocal(root) {
  const { local } = layout(root);
  fs.mkdirSync(local, { recursive: true });
  try {
    fs.writeFileSync(path.join(local, '.gitignore'), '*\n', { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}

/**
 * Adds one line to the local event log. The log is a hint about who did what, never the status.
 * One write that starts and ends with a newline: a line torn by a crash cannot damage the next one.
 * An edit has `subject` = the project-relative path, `data.sha256` = the file hash afterwards and,
 * for an artifact file, `data.nodes` = {node ID: own}.
 */
function appendEvent(root, { type, feature, subject, actor, data }) {
  const at = new Date().toISOString();
  const { events } = layout(root);
  ensureLocal(root);
  fs.mkdirSync(events, { recursive: true });
  const line = JSON.stringify({ schema: 'ux/event@1', type, at, feature, subject, actor, data });
  fs.appendFileSync(path.join(events, `events-${at.slice(0, 10).replaceAll('-', '')}.jsonl`), `\n${line}\n`);
}

/** All readable events that name an actor, oldest first. */
function readEvents(root) {
  const { events } = layout(root);
  let names = [];
  try {
    names = fs.readdirSync(events).filter((name) => /^events-\d{8}\.jsonl$/.test(name)).sort();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return names.flatMap((name) => fs.readFileSync(path.join(events, name), 'utf8').split('\n')).flatMap((line) => {
    try {
      const event = JSON.parse(line);
      return typeof event?.actor?.id === 'string' ? [event] : [];
    } catch {
      return []; // An empty or torn line.
    }
  });
}

/** The names of all feature folders, sorted. */
function featureNames(root) {
  try {
    const entries = fs.readdirSync(layout(root).features, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory() && featureDir(root, entry.name)).map(({ name }) => name).sort();
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

/** The nodes of the project and of every feature. */
function allNodes(root) {
  const ofFeature = (slug) => [...loadFeature(root, slug).nodes.values()].filter(({ scope }) => scope === 'feature');
  return [...loadProject(root).nodes.values(), ...featureNames(root).flatMap(ofFeature)];
}

/**
 * Who wrote the covered content and the given files, as far as the log knows. `complete` is false
 * when some of it has no event. `covers` maps node IDs, or `file:<path>`, to a hash or to {own}.
 */
function authorship(root, covers, files = []) {
  const events = readEvents(root);
  const nodes = allNodes(root).filter(({ id }) => Object.hasOwn(covers, id));
  // The first event with a value wrote it. Later ones may only have edited something else in that file.
  const ofNode = (id, own) => events.find(({ data }) => data?.nodes?.[id] === own);
  const ofFile = (rel, hash) => events.find(({ subject, data }) =>
    typeof subject === 'string' && data?.sha256 === hash && samePath(path.resolve(root, subject), path.resolve(root, rel)));

  const found = [];
  const listed = new Set(files);
  for (const [id, value] of Object.entries(covers)) {
    const own = value.own ?? value;
    if (id.startsWith(FILE_PREFIX)) {
      found.push(ofFile(id.slice(FILE_PREFIX.length), own));
      continue;
    }
    const matching = nodes.filter((node) => node.id === id);
    const document = matching.find(({ kind }) => kind === 'DOC');
    // Which files a node listed is unknown once it is gone.
    found.push(matching.length ? ofNode(id, own) ?? (document && ofFile(document.file, own)) : undefined);
    for (const { kind, data } of matching) {
      if (LISTS_FILES.includes(kind)) for (const file of data.files ?? []) listed.add(file);
    }
  }
  for (const rel of listed) {
    const hash = hashProjectFile(root, rel);
    found.push(hash ? ofFile(rel, hash) : undefined);
  }

  const known = found.filter(Boolean);
  return { authors: [...new Set(known.map(({ actor }) => actor.id))].sort(), complete: known.length === found.length };
}

/** Everyone who wrote the covered content, or null when that is not known for all of it. */
function authorsOf(root, covers) {
  const { authors, complete } = authorship(root, covers);
  return complete ? authors : null;
}

module.exports = { FILE_PREFIX, allNodes, appendEvent, authorship, authorsOf, ensureLocal, featureNames };
