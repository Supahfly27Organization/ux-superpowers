'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { featureSlugs, hashProjectFile, loadFeature, loadProject } = require('./artifacts.cjs');
const { fileKeys, layout, pathKey } = require('./paths.cjs');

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
 * An edit has `subject` = the project-relative path behind links, `data.typed` = the path as it was
 * typed when that differs, `data.sha256` = the file hash afterwards and, for an artifact file,
 * `data.nodes` = {node ID: own}. An edit that nobody saw has no actor.
 */
function appendEvent(root, { type, feature, subject, actor, data }) {
  const at = new Date().toISOString();
  const { events } = layout(root);
  ensureLocal(root);
  fs.mkdirSync(events, { recursive: true });
  const line = JSON.stringify({ schema: 'ux/event@1', type, at, feature, subject, actor, data });
  fs.appendFileSync(path.join(events, `events-${at.slice(0, 10).replaceAll('-', '')}.jsonl`), `\n${line}\n`);
}

/** All readable events, oldest first. */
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
      return event !== null && typeof event === 'object' ? [event] : [];
    } catch {
      return []; // An empty or torn line.
    }
  });
}

/** The nodes of the project and of every feature. */
function allNodes(root) {
  const ofFeature = (slug) => [...loadFeature(root, slug).nodes.values()].filter(({ scope }) => scope === 'feature');
  return [...loadProject(root).nodes.values(), ...featureSlugs(root).flatMap(ofFeature)];
}

/** One form for every way to write the ID of an agent. Empty when there is no ID. */
const agentKey = (id) => String(id ?? '').trim().toLowerCase().replace(/^(agent:\s*)+/, '');

/**
 * Everyone who wrote any version of the covered content and of the given files, as far as the log
 * knows. `complete` is false when the current version has no event, or an event has no actor.
 * `agents` holds the keys of all agents in the log. `covers` maps node IDs, or `file:<path>`, to a
 * hash or to {own}.
 */
function authorship(root, covers, files = []) {
  const events = readEvents(root);
  const bySubject = Map.groupBy(events.filter(({ subject }) => typeof subject === 'string'), ({ subject }) => subject);
  const nodes = allNodes(root).filter(({ id }) => Object.hasOwn(covers, id));

  // An event of an artifact file names all its nodes. Only a new value means that this node was edited.
  const editsOfNode = (id, own) => {
    const named = events.filter(({ data }) => typeof data?.nodes?.[id] === 'string');
    const edits = named.filter((event, i) => event.data.nodes[id] !== named[i - 1]?.data.nodes[id]);
    return { edits, isLogged: edits.some(({ data }) => data.nodes[id] === own) };
  };
  const editsOfFile = (rel, hash) => {
    const keys = fileKeys(root, rel);
    const edits = [...bySubject].filter(([subject]) => keys.includes(pathKey(path.resolve(root, subject)))).flatMap(([, list]) => list);
    return { edits, isLogged: hash !== null && edits.some(({ data }) => data?.sha256 === hash) };
  };

  const found = [];
  const listed = new Set(files);
  for (const [id, value] of Object.entries(covers)) {
    const own = value.own ?? value;
    if (id.startsWith(FILE_PREFIX)) {
      found.push(editsOfFile(id.slice(FILE_PREFIX.length), own));
      continue;
    }
    const matching = nodes.filter((node) => node.id === id);
    const ways = [editsOfNode(id, own), ...matching.filter(({ kind }) => kind === 'DOC').map(({ file }) => editsOfFile(file, own))];
    // Which files a node listed is unknown once it is gone.
    const isLogged = matching.length > 0 && ways.some((way) => way.isLogged);
    found.push({ edits: ways.flatMap((way) => way.edits), isLogged });
    for (const { kind, data } of matching) {
      if (LISTS_FILES.includes(kind)) for (const file of data.files ?? []) listed.add(file);
    }
  }
  for (const rel of listed) found.push(editsOfFile(rel, hashProjectFile(root, rel)));

  const authors = new Map();
  for (const { actor } of found.flatMap(({ edits }) => edits)) {
    const key = agentKey(actor?.id);
    if (!authors.has(key)) authors.set(key, String(actor?.id ?? '').trim());
  }
  const hasUnknown = authors.delete('');
  return {
    authors: [...authors.values()].sort(),
    complete: !hasUnknown && found.every(({ isLogged }) => isLogged),
    agents: new Set(events.filter(({ actor }) => actor?.type === 'agent').map(({ actor }) => agentKey(actor.id)).filter(Boolean)),
  };
}

/** Everyone who wrote any version of the covered content, or null when that is not known for all of it. */
function authorsOf(root, covers) {
  const { authors, complete } = authorship(root, covers);
  return complete ? authors : null;
}

module.exports = {
  FILE_PREFIX, agentKey, allNodes, appendEvent, authorship, authorsOf, ensureLocal, featureNames: featureSlugs,
  readEvents,
};
