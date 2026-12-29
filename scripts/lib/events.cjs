'use strict';

const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {
  KINDS_WITH_CONTENT, featureSlugs, hashDefinition, hashProjectFile, loadFeature, loadProject,
} = require('./artifacts.cjs');
const { hashLoosely, sha256 } = require('./hash.cjs');
const { cannotRead, fileKeys, findObstacle, isMissing, layout, pathKey, samePath, toRel } = require('./paths.cjs');

// The files that these nodes list are part of what a reviewer judges.
const LISTS_FILES = [...KINDS_WITH_CONTENT, 'PCMP'];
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

// ---- The log

/*
 * The local event log is a hint about who did what, never the status. It is in `.ux-superpowers/events`:
 * - `files/<key>.jsonl`: the edits of one file. An edit has to know the earlier ones of its file only.
 * - `other.jsonl`: every other event.
 * - `events-<day>.jsonl`: events of any kind, as older versions of the plugin wrote them. These are only read.
 *   A session that started before an update can still add to them, beside newer sessions.
 *
 * Lines are only ever appended, each in one write that starts and ends with a newline: a line torn by a crash
 * cannot damage the next one, and sessions can write at the same time.
 *
 * A reviewer counts as independent only when the log names everyone who wrote what is reviewed. So nothing here
 * may leave somebody out in silence. Where the log cannot tell, it names one author too many, or nobody
 * (`unknown`). Two things cannot be relied on: that every line can be read, and the order of events of different
 * files, because the clock can be set back. The order within one file is that of the lines.
 */
const EDITS = ['artifact.created', 'artifact.revised'];
const DAY_LOG = /^events-(\d{8})\.jsonl$/;
/** The type of what stands for a line that cannot be read. Somebody edited something there. */
const LOST = 'lost';
/** The start of a damaged line that still says that it was no edit. */
const NO_EDIT = /^\{"schema":"ux\/event@1",(?:"id":"[^"]*",)?"type":"(?!artifact\.)[\w.]+"/;

/** The log of the edits of one file. One name for each spelling of its path, on every system. */
function editLog(root, file) {
  const key = toRel(root, path.resolve(root, file)).normalize('NFC').toLowerCase();
  return path.join(layout(root).events, 'files', `${sha256(key).slice(0, 16)}.jsonl`);
}

/** The names in a folder that may not exist. */
function namesIn(folder) {
  try {
    return fs.readdirSync(folder).sort();
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

/**
 * The events in a file of the log, in the order in which they were added, with {type: LOST} for a line that
 * cannot be read. `isWanted` can rule lines out unread.
 */
function readLog(file, isWanted = () => true) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
  return text.split('\n').flatMap((line) => {
    if (!line.trim() || !isWanted(line)) return [];
    try {
      const event = JSON.parse(line);
      if (typeof event?.type === 'string') return [event];
    } catch { /* A damaged line. */ }
    return NO_EDIT.test(line) ? [] : [{ type: LOST }];
  });
}

/** What has to be written about these definitions when `before` is known: the new ones, and null for each that is gone. */
function changedDefinitions(before, now) {
  const gone = Object.keys(before).filter((id) => !Object.hasOwn(now, id)).map((id) => [id, null]);
  return Object.fromEntries([...Object.entries(now).filter(([id, hash]) => before[id] !== hash), ...gone]);
}

/**
 * The edits of one file with all definitions, as appendEvent got them. An event with a `base` holds only
 * what differs from the event with that ID. It is named, because two sessions can add to the same version.
 * When the line of the base is damaged, the event and all that build on it get `isIncomplete`: the file can
 * have held more nodes than their definitions say.
 */
function restoreDefinitions(events) {
  const known = new Map();
  return events.map((event) => {
    const { base, ...data } = event.data ?? {};
    let isIncomplete = false;
    if (base !== undefined) {
      const before = known.get(base);
      const changes = Object.entries(data.definitions ?? {});
      const all = { ...before?.definitions, ...data.definitions };
      for (const [id, hash] of changes) if (hash === null) delete all[id];
      data.definitions = before && !changes.length ? before.definitions : all;
      isIncomplete = !before || before.isIncomplete;
    }
    if (!data.definitions) return event;
    if (event.id) known.set(event.id, { definitions: data.definitions, isIncomplete });
    return { ...event, data, ...(isIncomplete && { isIncomplete }) };
  });
}

/**
 * The log of the edits of one file. A lost edit was one of the file that the other lines name. It has no
 * `subject` when they name none, or several: names that differ only in case share a log.
 */
function readEditLog(file) {
  const events = readLog(file);
  const isNamed = ({ subject }) => typeof subject === 'string';
  const names = new Set(events.filter(isNamed).map((event) => event.subject));
  const subject = names.size === 1 ? [...names][0] : undefined;
  return restoreDefinitions(events).map((event) => (isNamed(event) ? event : { type: LOST, subject, data: { unreadable: true } }));
}

/**
 * Adds one event to the log. An edit has `subject` = the project-relative path behind links and in `data`:
 * - `typed`: the path as it was typed, when that differs
 * - `sha256` and `loose`: the hashes of the file afterwards, see hashLoosely
 * - `nodes`: {node ID: own} of the nodes that it changed
 * - `definitions`: {node ID: hash} of all nodes that the file holds, see hashDefinition. Only those that
 *   changed are written, and readers get all of them, see restoreDefinitions
 * - `unreadable`: true when it left an artifact file that cannot be used
 * An edit that nobody saw has no actor.
 */
function appendEvent(root, { type, feature, subject, actor, data }) {
  const isEdit = EDITS.includes(type) && typeof subject === 'string';
  const file = isEdit ? editLog(root, subject) : path.join(layout(root).events, 'other.jsonl');
  // Without definitions, a file that can be used holds no nodes. For most files that was never different.
  const last = isEdit && !data?.unreadable
    ? readEditLog(file).findLast((event) => event.id && event.data?.definitions && !event.isIncomplete) : null;
  const changes = last && changedDefinitions(last.data.definitions, data?.definitions ?? {});
  const written = last ? { ...data, base: last.id, definitions: Object.keys(changes).length ? changes : undefined } : data;
  ensureLocal(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const event = {
    schema: 'ux/event@1', id: randomUUID().slice(0, 13), type, at: new Date().toISOString(), feature, subject, actor, data: written,
  };
  fs.appendFileSync(file, `\n${JSON.stringify(event)}\n`);
}

/** The time of an event as appendEvent writes it, or an empty text. */
const timeOf = ({ at }) => (/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(at) && !Number.isNaN(Date.parse(at)) ? at : '');

/**
 * The events of several files of the log, oldest first. Within a file the order stays, also where the clock
 * was set back. Between files it is only as good as the clock.
 */
function inOrder(logs) {
  const timed = logs.flatMap((events) => {
    let time = '';
    return events.map((event) => {
      if (timeOf(event) > time) time = timeOf(event);
      return { time, event };
    });
  });
  const compare = (a, b) => (a.time < b.time ? -1 : Number(a.time > b.time));
  return timed.sort(compare).map(({ event }) => event);
}

const dayLogs = (root) => namesIn(layout(root).events).filter((name) => DAY_LOG.test(name));

// No edits are written to other.jsonl.
const readOther = (file) => readLog(file).filter(({ type }) => type !== LOST);

/** The files of the log, as {file, read}. `holdsEdits` is false for the one without edits. */
function logFiles(root) {
  const { events } = layout(root);
  const files = path.join(events, 'files');
  const other = path.join(events, 'other.jsonl');
  return [
    ...dayLogs(root).map((name) => ({ file: path.join(events, name), read: readLog, holdsEdits: true })),
    ...(namesIn(events).includes('other.jsonl') ? [{ file: other, read: readOther, holdsEdits: false }] : []),
    ...namesIn(files).filter((name) => name.endsWith('.jsonl'))
      .map((name) => ({ file: path.join(files, name), read: readEditLog, holdsEdits: true })),
  ];
}

/** An error with `isLogProblem` and `exitCode`, whose message says what is wrong with the log and what to do about it. */
function logError(root, problem) {
  const { place, why } = problem;
  return Object.assign(new Error(`The event log in ${toRel(root, layout(root).events)} cannot be used: ${place} ${why}. A person can `
    + `repair ${place} and its permissions, or move it away: the log then starts again, and reviews of work from before count as unverified`),
  { exitCode: 2, isLogProblem: true });
}

/**
 * What the function returns. When the file system refuses, throws a logError about this place in the log, or
 * about the folder around it that keeps everybody out.
 */
function withPlace(root, absPath, read) {
  try {
    return read();
  } catch (error) {
    throw error.isLogProblem ? error : findLogObstacle(root) ?? logError(root, { place: toRel(root, absPath), why: cannotRead(error) });
  }
}

const listLogs = (root) => withPlace(root, layout(root).events, () => logFiles(root));

/** The events of each file of the log. */
const readLogs = (root) => listLogs(root).map(({ file, read }) => withPlace(root, file, () => read(file)));

/** The error about something other than a folder where the log should be, or null. Nothing at all is no problem. */
function findLogObstacle(root) {
  const { local, events } = layout(root);
  const obstacle = findObstacle([local, events, path.join(events, 'files')]);
  return obstacle && logError(root, { place: toRel(root, obstacle.path), why: obstacle.why });
}

/** What the function returns, or the logError that it throws. */
function catchLogError(read) {
  try {
    return read();
  } catch (error) {
    if (!error.isLogProblem) throw error;
    return error;
  }
}

/** Throws when this file of the log cannot be opened or is not a file. */
function assertReadable(root, file) {
  const handle = withPlace(root, file, () => fs.openSync(file, 'r'));
  try {
    if (!fs.fstatSync(handle).isFile()) throw logError(root, { place: toRel(root, file), why: 'is not a file' });
  } finally {
    fs.closeSync(handle);
  }
}

/**
 * The error about a log that is there and cannot be used, or null. It does not read what is in the files,
 * so it is quick and does not see damaged lines.
 */
function findLogProblem(root) {
  return findLogObstacle(root) ?? catchLogError(() => {
    for (const { file } of listLogs(root)) assertReadable(root, file);
    return null;
  });
}

/**
 * All events that can be read, oldest first, and as `problem` the error when a part of the log cannot be used.
 * For those who may not take "no event" for "no edit". A damaged line among others is no problem.
 */
function inspectLog(root) {
  const problems = [findLogObstacle(root)];
  const files = catchLogError(() => listLogs(root));
  const logs = (Array.isArray(files) ? files : []).map(({ file, read, holdsEdits }) => {
    const log = catchLogError(() => withPlace(root, file, () => read(file)));
    if (!Array.isArray(log)) problems.push(log);
    else if (holdsEdits && log.every(({ type }) => type === LOST)) {
      problems.push(logError(root, { place: toRel(root, file), why: 'has no line that can be read' }));
    }
    return Array.isArray(log) ? log : [];
  });
  if (!Array.isArray(files)) problems.push(files);
  const problem = problems.find(Boolean) ?? null;
  return { events: inOrder(logs), problem };
}

/** All events, oldest first. */
const readEvents = (root) => inOrder(readLogs(root));

/**
 * The latest edits of a file, oldest first, with the last one that logged its content if there is one. It
 * reads the log of this file and, where an older version of the plugin wrote events, only the days since
 * the last of these edits.
 */
function readLatestEdits(root, absPath) {
  const known = new Map();
  const isFile = (subject) => {
    if (!known.has(subject)) known.set(subject, samePath(path.resolve(root, subject), absPath));
    return known.get(subject);
  };
  const isOfFile = ({ subject }) => typeof subject === 'string' && isFile(subject);
  // Quicker than parsing the line. The first match is the subject, because nothing before it holds free text.
  const isWanted = (line) => {
    const [, subject] = /"subject":("(?:[^"\\]|\\.)*")/.exec(line) ?? [];
    try {
      return subject !== undefined && isFile(JSON.parse(subject));
    } catch {
      return false; // A damaged line.
    }
  };
  const own = readEditLog(editLog(root, absPath)).filter(isOfFile);
  const since = timeOf(own.findLast(timeOf) ?? {}).slice(0, 10).replaceAll('-', '');
  const older = [];
  for (const name of dayLogs(root).reverse()) {
    if (since > DAY_LOG.exec(name)[1]) break;
    older.unshift(readLog(path.join(layout(root).events, name), isWanted).filter(isOfFile));
    if (!since && older[0].some(({ data }) => typeof data?.sha256 === 'string')) break;
  }
  return inOrder([older.flat(), own]);
}

// ---- Authors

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
 * The events that left the file of this node unusable, and the lost ones. Nobody can tell what they changed,
 * so they count as edits of the node when the file had it before or has it afterwards, or may have had it.
 * `events` are those of one file. Where they come from several files of the log, their order is not certain,
 * so there it is enough that the file had the node at any time.
 */
function findUnreadable(events, id, { isInFileNow, isOrdered }) {
  const has = ({ data, isIncomplete }) => Boolean(isIncomplete) || Object.hasOwn(data?.definitions ?? {}, id);
  const isReadable = ({ data }) => data?.unreadable !== true;
  if (!isOrdered) return isInFileNow || events.some(has) ? events.filter((event) => !isReadable(event)) : [];
  return events.filter((event, i) => {
    if (isReadable(event)) return false;
    const last = events.slice(0, i).findLast(isReadable);
    const next = events.slice(i).find(isReadable);
    return Boolean(last && has(last)) || (next ? has(next) : isInFileNow);
  });
}

/**
 * Everyone who wrote any version of the covered content and of the given files, as far as the log
 * knows. `unknown` names the files and nodes whose current version has no event, or with an event that
 * has no actor or cannot be read. A version that differs from the last logged one only in its form counts as logged.
 * `agents` holds the keys of all agents in the log. `covers` maps node IDs, or `file:<path>`, to a
 * hash or to {own}.
 */
function authorship(root, covers, files = []) {
  const logs = readLogs(root);
  const events = inOrder(logs);
  const logOf = new Map(logs.flatMap((list) => list.map((event) => [event, list])));
  const isInOneLog = (list) => list.every((event) => logOf.get(event) === logOf.get(list[0]));
  // A line that names no file can be about any.
  const isAnyLost = events.some(({ type, subject }) => type === LOST && subject === undefined);
  const fileEvents = events.filter(({ subject }) => typeof subject === 'string');
  const keyOf = new Map(fileEvents.map(({ subject }) => [subject, pathKey(path.resolve(root, subject))]));
  const eventsOfFiles = [...Map.groupBy(fileEvents, ({ subject }) => keyOf.get(subject))]
    .map(([key, list]) => ({ key, list, isOrdered: isInOneLog(list) }));
  const nodes = allNodes(root).filter(({ id }) => Object.hasOwn(covers, id));

  // An event can name nodes that it did not edit. Only a new value means that this node was edited. After a move the
  // events are in several files of the log, and nobody can tell for certain which value was there before.
  const editsOfNode = (id, own, matching) => {
    const named = events.filter(({ data }) => typeof data?.nodes?.[id] === 'string');
    const edits = isInOneLog(named) ? named.filter((event, i) => event.data.nodes[id] !== named[i - 1]?.data.nodes[id]) : named;
    // The files of a prototype or wireframe are looked at one by one, so here only its definition has to be known.
    const current = matching.filter((node) => node.own === own).map((node) => hashDefinition(node.data));
    const isLogged = edits.some(({ data }) => data.nodes[id] === own || current.includes(data.definitions?.[id]));
    const keys = matching.flatMap(({ file }) => fileKeys(root, file));
    const unreadable = eventsOfFiles.flatMap(({ key, list, isOrdered }) =>
      findUnreadable(list, id, { isInFileNow: keys.includes(key), isOrdered }));
    return { edits: [...edits, ...unreadable], isLogged };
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
  const isUnknown = ({ edits, isLogged }) => isAnyLost || !isLogged || edits.some(({ actor }) => !agentKey(actor?.id));
  const unknown = [...new Set(found.filter(isUnknown).map(({ name }) => name))];
  return {
    authors: [...authors.values()].sort(),
    unknown,
    agents: new Set(events.filter(({ actor }) => actor?.type === 'agent').map(({ actor }) => agentKey(actor.id)).filter(Boolean)),
  };
}

module.exports = {
  EDITS, FILE_PREFIX, LOST, agentKey, allNodes, appendEvent, authorship, editLog, ensureLocal, featureNames: featureSlugs,
  findLogProblem, inspectLog, readEvents, readLatestEdits,
};
