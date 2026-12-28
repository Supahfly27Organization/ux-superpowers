'use strict';

const path = require('node:path');
const { featureDir, hashProjectFile } = require('../lib/artifacts.cjs');
const { appendEvent } = require('../lib/events.cjs');
const { classify } = require('../lib/mapping.cjs');
const { samePath, toRel } = require('../lib/paths.cjs');
const { readRecords } = require('../lib/records.cjs');
const { takeTurn } = require('../lib/session.cjs');
const { editedNodes } = require('./edited-nodes.cjs');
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
    .some(([rel, hash]) => hash !== sha256 && samePath(path.resolve(root, rel), file)));
}

function handle(input, { root, file }) {
  const rel = file && toRel(root, file);
  const sha256 = file && hashProjectFile(root, rel);
  if (!sha256) return null; // Already gone again.
  const nodes = editedNodes(root, file, input.tool_response);
  if (!nodes) return null;

  const { session_id: session, agent_id: agent } = input;
  const owners = ownersOf(root, classify(root, file));
  // authorship in events.cjs reads this: it is how a reviewer who wrote the work is recognized.
  appendEvent(root, {
    type: input.tool_response?.type === 'create' ? 'artifact.created' : 'artifact.revised',
    feature: placeOf(root, rel)?.owner ?? owners[0],
    subject: rel,
    actor: { type: 'agent', id: agent ?? `main:${session}` },
    data: { sha256, ...(Object.keys(nodes).length && { nodes }) },
  });

  const texts = owners.flatMap((name) => {
    // For the Stop hook: this session worked on the feature.
    takeTurn(root, session, `edited ${name}`);
    const checks = outdatedEvidence(root, name, file, sha256)
      .filter((record) => takeTurn(root, session, `outdated ${name} ${record.file}`)).map(({ data }) => data.check);
    if (!checks.length) return [];
    return `${quote(rel)} changed, so this evidence for ${nameOf(name)} is out of date: ${checks.sort().join(', ')}. `
      + `Run these checks again when the change is complete.\nNext: ${statusCommand(name)}`;
  });
  return texts.length ? addContext('PostToolUse', texts.join('\n')) : null;
}

module.exports = { handle };
