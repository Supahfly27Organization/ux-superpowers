'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { featureSlugs, hashDefinition, hashProjectFile, loadFeature, loadProject } = require('./artifacts.cjs');
const { hashLoosely } = require('./hash.cjs');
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
 * An edit has `subject` = the project-relative path behind links and in `data`:
 * - `typed`: the path as it was typed, when that differs
 * - `sha256` and `loose`: the hashes of the file afterwards, see hashLoosely
 * - `nodes`: {node ID: own} of the nodes that it changed
 * - `definitions`: {node ID: hash} of all nodes that the file holds, see hashDefinition
 * - `unreadable`: true when it left an artifact file that cannot be used
 * An edit that nobody saw has no actor.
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

/** The loose hash of a file now, or null. */
function looseHashOf(root, rel) {
  try {
    return hashLoosely(fs.readFileSync(path.resolve(root, rel)));
  } catch {
    return null;
  }
}

/**
 * The events that left the file of this node unusable. Nobody can tell what they changed, so they count
 * as edits of the node when the file had it before or has it afterwards.
 */
function findUnreadable(events, id, isInFileNow) {
  const has = (event) => (event ? Object.hasOwn(event.data?.definitions ?? {}, id) : false);
  return [...Map.groupBy(events, ({ subject }) => subject).values()].flatMap((list) => list.filter((event, i) => {
    if (event.data?.unreadable !== true) return false;
    const isReadable = ({ data }) => data?.unreadable !== true;
    const next = list.slice(i).find(isReadable);
    return has(list.slice(0, i).findLast(isReadable)) || (next ? has(next) : isInFileNow(event));
  }));
}

/**
 * Everyone who wrote any version of the covered content and of the given files, as far as the log
 * knows. `complete` is false when the current version has no event, or an event has no actor, and
 * `unknown` names the files and nodes for which that is so. A version that differs from the last logged
 * one only in its form counts as logged.
 * `agents` holds the keys of all agents in the log. `covers` maps node IDs, or `file:<path>`, to a
 * hash or to {own}.
 */
function authorship(root, covers, files = []) {
  const events = readEvents(root);
  const fileEvents = events.filter(({ subject }) => typeof subject === 'string');
  const keyOf = new Map(fileEvents.map(({ subject }) => [subject, pathKey(path.resolve(root, subject))]));
  const nodes = allNodes(root).filter(({ id }) => Object.hasOwn(covers, id));

  // An event of an artifact file names all its nodes. Only a new value means that this node was edited.
  const editsOfNode = (id, own, matching) => {
    const named = events.filter(({ data }) => typeof data?.nodes?.[id] === 'string');
    const edits = named.filter((event, i) => event.data.nodes[id] !== named[i - 1]?.data.nodes[id]);
    // The files of a prototype are looked at one by one, so here only its definition has to be known.
    const current = matching.filter((node) => node.own === own).map((node) => hashDefinition(node.data));
    const isLogged = edits.some(({ data }) => data.nodes[id] === own || current.includes(data.definitions?.[id]));
    const isInFile = ({ subject }) => matching.some(({ file }) => fileKeys(root, file).includes(keyOf.get(subject)));
    return { edits: [...edits, ...findUnreadable(fileEvents, id, isInFile)], isLogged };
  };
  const editsOfFile = (rel, hash) => {
    const keys = fileKeys(root, rel);
    const edits = fileEvents.filter(({ subject }) => keys.includes(keyOf.get(subject)));
    const loose = edits.at(-1)?.data?.loose;
    const isReformatted = () => Boolean(loose) && hash === hashProjectFile(root, rel) && loose === looseHashOf(root, rel);
    return { name: rel, edits, isLogged: hash !== null && (edits.some(({ data }) => data?.sha256 === hash) || isReformatted()) };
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
    const ways = [editsOfNode(id, own, matching), ...matching.filter(({ kind }) => kind === 'DOC').map(({ file }) => editsOfFile(file, own))];
    // Which files a node listed is unknown once it is gone.
    const isLogged = matching.length > 0 && ways.some((way) => way.isLogged);
    found.push({ name: matching[0]?.kind === 'DOC' ? matching[0].file : id, edits: ways.flatMap((way) => way.edits), isLogged });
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
  authors.delete('');
  const isUnknown = ({ edits, isLogged }) => !isLogged || edits.some(({ actor }) => !agentKey(actor?.id));
  const unknown = [...new Set(found.filter(isUnknown).map(({ name }) => name))];
  return {
    authors: [...authors.values()].sort(),
    complete: !unknown.length,
    unknown,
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
