'use strict';

const path = require('node:path');
const { featureDir, hashProjectFile } = require('../lib/artifacts.cjs');
const { appendEvent } = require('../lib/events.cjs');
const { classify } = require('../lib/mapping.cjs');
const { fileKeys, pathKey, toRel } = require('../lib/paths.cjs');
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
  return [...latest.values()].filter(({ data }) => data.verdict === 'pass' && Object.entries(data.sources)
    .some(([rel, hash]) => hash !== sha256 && fileKeys(root, rel).includes(pathKey(file))));
}

/** Logs the edit in one project and returns what to say about it. `files[0]` is the real path. */
function track(input, { root, files }) {
  const [file] = files;
  const [rel, typed] = files.map((name) => toRel(root, name));
  const sha256 = hashProjectFile(root, rel);
  if (!sha256) return []; // Already gone again.
  const { session_id: session, agent_id: agent, tool_response: response } = input;
  const { nodes, unseen } = readEdit(root, file, response);

  const cache = {};
  const owners = [...new Set(files.flatMap((name) => ownersOf(root, classify(root, name, cache))))];
  const feature = files.map((name) => placeOf(root, toRel(root, name))?.owner).find(Boolean) ?? owners[0];
  // authorship in events.cjs reads these: it is how a reviewer who wrote the work is recognized.
  const log = (event, data) => appendEvent(root, {
    ...event, feature, subject: rel, data: { typed, sha256: data.sha256, ...(Object.keys(data.nodes).length && { nodes: data.nodes }) },
  });
  if (unseen) log({ type: 'artifact.revised' }, unseen);
  if (!nodes) return [];
  const type = response?.type === 'create' ? 'artifact.created' : 'artifact.revised';
  log({ type, actor: { type: 'agent', id: agent ?? `main:${session}` } }, { sha256, nodes });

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
