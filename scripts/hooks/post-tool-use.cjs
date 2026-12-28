'use strict';

const path = require('node:path');
const { PROJECT, featureDir, hashProjectFile } = require('../lib/artifacts.cjs');
const { appendEvent } = require('../lib/events.cjs');
const { classify } = require('../lib/mapping.cjs');
const { fileMatcher, toRel } = require('../lib/paths.cjs');
const { readRecords } = require('../lib/records.cjs');
const { takeTurn } = require('../lib/session.cjs');
const { readEdit } = require('./edited-nodes.cjs');
const { addContext, nameOf, ownersOf, placeOf, quote, statusCommand } = require('./shared.cjs');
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

/** True for the place of a file that holds nodes: the shared files of the project, and those of a feature. */
const isNodesFile = (place) => (place?.owner === PROJECT
  ? /^(?:tokens|components)\.json$/i.test(place.inside)
  : /^(?!feature\.json$)[^/.][^/]*\.json$/i.test(place?.inside ?? ''));

/** Logs the edit in one project and returns what to say about it. `files[0]` is the real path. */
function track(input, { root, files }) {
  const [file] = files;
  const [rel, typed] = files.map((name) => toRel(root, name));
  const sha256 = hashProjectFile(root, rel);
  if (!sha256) return []; // Already gone again.
  const { session_id: session, agent_id: agent, tool_response: response } = input;

  const cache = {};
  const owners = [...new Set(files.flatMap((name) => ownersOf(root, classify(root, name, cache))))];
  const place = files.map((name) => placeOf(root, toRel(root, name))).find(Boolean);
  const { edit, unseen } = readEdit(root, file, { response, isArtifact: isNodesFile(place) });
  // authorship in events.cjs reads these: it is how a reviewer who wrote the work is recognized.
  const log = (event, data) =>
    appendEvent(root, { ...event, feature: place?.owner ?? owners[0], subject: rel, data: { typed, ...data } });
  if (unseen) log({ type: 'artifact.revised' }, unseen);
  if (!edit) return [];
  const type = response?.type === 'create' ? 'artifact.created' : 'artifact.revised';
  log({ type, actor: { type: 'agent', id: agent ?? `main:${session}` } }, edit);

  return owners.flatMap((name) => {
    // For the Stop hook: this session worked on the feature.
    takeTurn(root, session, `edited ${name}`);
    const checks = outdatedEvidence(root, name, file, sha256)
      .filter((record) => takeTurn(root, session, `outdated ${name} ${record.file}`)).map(({ data }) => data.check);
    if (!checks.length) return [];
    return `${quote(rel)} changed, so this evidence for ${nameOf(name)} is out of date: ${checks.sort().join(', ')}. `
      + `Run these checks again when the change is complete.\nNext: ${statusCommand(name)}`;
  });
}

function handle(input, { places }) {
  const texts = places.flatMap((place) => track(input, place));
  return texts.length ? addContext('PostToolUse', texts.join('\n')) : null;
}

module.exports = { handle };
