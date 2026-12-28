'use strict';

const path = require('node:path');
const { featureDir, hashProjectFile, loadFeature } = require('../lib/artifacts.cjs');
const { allNodes, appendEvent } = require('../lib/events.cjs');
const { classify } = require('../lib/mapping.cjs');
const { samePath, toRel, uxCommand } = require('../lib/paths.cjs');
const { readRecords } = require('../lib/records.cjs');
const { takeTurn } = require('../lib/session.cjs');
const { addContext, holdsFile, oneLine, placeOf } = require('./shared.cjs');
const evidenceSchema = require('../../schemas/evidence.schema.json');

/** The features whose own work a UI file is. A redesign that only claims a listed component is not one of them. */
function ownersOf(root, { kind, features, components }) {
  if (kind === 'feature') return features;
  if (kind !== 'component') return [];
  return features.filter((name) => {
    const { nodes } = loadFeature(root, name);
    return components.some((id) => nodes.get(id)?.scope === 'feature');
  });
}

/** The checks whose latest result was a pass for another version of this file, as {file, data}. */
function outdatedEvidence(root, name, file, sha256) {
  const { records } = readRecords(path.join(featureDir(root, name), 'evidence'), evidenceSchema);
  const latest = new Map();
  for (const record of records) {
    const known = latest.get(record.data.check);
    if (!known || Date.parse(known.data.at) <= Date.parse(record.data.at)) latest.set(record.data.check, record);
  }
  return [...latest.values()].filter(({ data }) => data.verdict === 'pass' && Object.entries(data.sources)
    .some(([rel, hash]) => hash !== sha256 && samePath(path.resolve(root, rel), file)));
}

function handle(input, { root, file }) {
  const rel = file && toRel(root, file);
  const sha256 = file && hashProjectFile(root, rel);
  if (!sha256) return null; // Already gone again.

  const { session_id: session, agent_id: agent } = input;
  const owners = ownersOf(root, classify(root, file));
  const nodes = allNodes(root).filter((node) => holdsFile(root, node, file)).map(({ id, own }) => [id, own]);
  // authorsOf in events.cjs reads this: it is how a reviewer who wrote the work is recognized.
  appendEvent(root, {
    type: input.tool_response?.type === 'create' ? 'artifact.created' : 'artifact.revised',
    feature: placeOf(rel)?.owner ?? owners[0],
    subject: rel,
    actor: { type: 'agent', id: agent ?? `main:${session}` },
    data: { sha256, ...(nodes.length && { nodes: Object.fromEntries(nodes) }) },
  });

  const texts = owners.flatMap((name) => {
    // For the Stop hook: this session worked on the feature.
    takeTurn(root, session, `edited ${name}`);
    const checks = outdatedEvidence(root, name, file, sha256)
      .filter((record) => takeTurn(root, session, `outdated ${name} ${record.file}`)).map(({ data }) => data.check);
    if (!checks.length) return [];
    return `${oneLine(rel)} changed, so this evidence for ${oneLine(name, 80)} is out of date: ${checks.sort().join(', ')}. `
      + `Run these checks again when the change is complete. Details: ${uxCommand(`status ${oneLine(name, 80)}`)}`;
  });
  return texts.length ? addContext('PostToolUse', texts.join('\n')) : null;
}

module.exports = { handle };
