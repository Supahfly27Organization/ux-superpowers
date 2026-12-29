'use strict';

const path = require('node:path');
const { PROJECT, featureDir, hashProjectFile } = require('../lib/artifacts.cjs');
const { appendEvent } = require('../lib/events.cjs');
const { classify } = require('../lib/mapping.cjs');
const { fileMatcher, quotedPath, toRel, uxCommand } = require('../lib/paths.cjs');
const { readRecords } = require('../lib/records.cjs');
const { hasNote, isFirst, isFirstForFile } = require('../lib/session.cjs');
const { describeErrors } = require('./component-note.cjs');
const { readEdit } = require('./edited-nodes.cjs');
const { cleanText } = require('../lib/text.cjs');
const { addContext, nameOf, ownersOf, placeOf, quote, safeOwner, statusCommand } = require('./shared.cjs');
const evidenceSchema = require('../../schemas/evidence.schema.json');

/** The checks whose latest result was a pass for another version of this file, as {file, data}. */
function outdatedEvidence(root, name, file, sha256) {
  const { records } = readRecords(path.join(featureDir(root, name), 'evidence'), evidenceSchema);
  const latest = new Map();
  for (const record of records) {
    const known = latest.get(record.data.check);
    if (!known || Date.parse(known.data.at) <= Date.parse(record.data.at)) latest.set(record.data.check, record);
  }
  const isFile = fileMatcher(root, file);
  return [...latest.values()].filter(({ data }) =>
    data.verdict === 'pass' && Object.entries(data.sources).some(([rel, hash]) => hash !== sha256 && isFile(rel)));
}

/**
 * How to go on when these checks are out of date. Evidence includes the files of components by itself.
 * Any other file has to be named again, and `ux status` does not notice when it is not.
 */
function describeRepeat(name, checks, rel, isListed) {
  if (isListed || !safeOwner(name)) return `Next: ${statusCommand(name)}`;
  const check = checks.length === 1 ? checks[0] : '<check>';
  const file = cleanText(rel) === rel ? quotedPath(rel) : '<file>';
  return 'No component lists this file, so name it with --source, together with the other files that the results named that way.\n'
    + `Next: ${uxCommand(`evidence ${name} ${check} --verdict <verdict> --source ${file} --by <role>:<agent-id>`)}`;
}

/** True for the place of a file that holds nodes: the shared files of the project, and those of a feature. */
const isNodesFile = (place) => (place?.owner === PROJECT
  ? /^(?:tokens|components)\.json$/i.test(place.inside)
  : /^(?!feature\.json$)[^/.][^/]*\.json$/i.test(place?.inside ?? ''));

/** What the file is to the workflow. When the features cannot be read, the edit still has to be logged. */
function look(root, file, cache) {
  try {
    return classify(root, file, cache);
  } catch (error) {
    if (!error.isUnreadable) throw error;
    return { kind: 'not-ui', features: [], components: [] };
  }
}

/** True when this session was told already. Not when that cannot be read, as in isFirst. */
function wasTold(root, session, note) {
  try {
    return hasNote(root, session, note);
  } catch {
    return false;
  }
}

/** True for the first to tell about this evidence, in this session and, for the same content of the file, in any other. */
function isNews(root, session, note, file, sha256) {
  return !wasTold(root, session, note) && isFirstForFile(root, file, `${note} ${sha256}`) && isFirst(root, session, note);
}

/** Logs the edit in one project and returns what to say about it. `files[0]` is the real path. */
function track(input, { root, config = {}, files }) {
  const [file] = files;
  const [rel, typed] = files.map((name) => toRel(root, name));
  const sha256 = hashProjectFile(root, rel);
  if (!sha256) return []; // Already gone again.
  const { session_id: session, agent_id: agent, tool_response: response } = input;

  const cache = {};
  const found = files.map((name) => look(root, name, cache));
  const owners = [...new Set(found.flatMap((item) => ownersOf(root, item)))];
  const isListed = found.some(({ kind }) => kind === 'component');
  const place = files.map((name) => placeOf(root, toRel(root, name))).find(Boolean);
  const { edit, unseen, nodes } = readEdit(root, file, { response, isArtifact: isNodesFile(place) });
  // authorship in events.cjs reads these: it is how a reviewer who wrote the work is recognized.
  const log = (event, data) =>
    appendEvent(root, { ...event, feature: place?.owner ?? owners[0], subject: rel, data: { typed, ...data } });
  if (unseen) log({ type: 'artifact.revised' }, unseen);
  if (!edit) return [];
  const type = response?.type === 'create' ? 'artifact.created' : 'artifact.revised';
  log({ type, actor: { type: 'agent', id: agent ?? `main:${session}` } }, edit);

  const outdated = owners.flatMap((name) => {
    // For the Stop hook: this session worked on the feature.
    isFirst(root, session, `edited ${name}`);
    const checks = outdatedEvidence(root, name, file, sha256)
      .filter((record) => isNews(root, session, `outdated ${name} ${record.file}`, file, sha256)).map(({ data }) => data.check);
    if (!checks.length) return [];
    return `${quote(rel)} changed, so this evidence for ${nameOf(name)} is out of date: ${checks.sort().join(', ')}. `
      + `Run these checks again when the change is complete.\n${describeRepeat(name, checks, rel, isListed)}`;
  });
  const errors = config.enforcement === 'off' ? null : describeErrors(root, file, { rel, sha256, nodes });
  return errors ? [errors, ...outdated] : outdated;
}

function handle(input, { places }) {
  const texts = places.flatMap((place) => track(input, place));
  return texts.length ? addContext('PostToolUse', texts.join('\n')) : null;
}

module.exports = { handle };
