'use strict';

const { loadFeature } = require('../lib/artifacts.cjs');
const { openCriticalFindings } = require('../lib/gates.cjs');
const { uxCommand } = require('../lib/paths.cjs');
const { readRecords } = require('../lib/records.cjs');
const {
  assertOneOf, misuse, newId, now, readFeature, recordDir, refusal, requireOptions, saveRecord,
} = require('../lib/support.cjs');
const findingSchema = require('../../schemas/finding.schema.json');

function addFinding(root, slug, taken, { severity, nodes: ids = [], evidence, recommendation }) {
  assertOneOf('--severity', severity, findingSchema.properties.severity.enum);
  const nodes = ids.flatMap((text) => text.split(',')).map((id) => id.trim()).filter(Boolean);
  const known = loadFeature(root, slug).nodes;
  const unknown = nodes.filter((id) => !known.has(id));
  if (unknown.length) {
    throw misuse(`--nodes names ${unknown.join(', ')}, which ${slug} does not have. Its nodes: ${[...known.keys()].join(', ')}`);
  }
  return { id: newId('FND', slug, taken), severity, status: 'open', nodes, evidence, recommendation };
}

/** The latest record of the finding with another status. */
function changeFinding(slug, findings, { id, status }) {
  assertOneOf('--status', status, ['fixed', 'wont-fix']);
  const history = findings.filter((finding) => finding.id === id);
  if (!history.length) {
    const ids = [...new Set(findings.map((finding) => finding.id))].join(', ') || 'none';
    throw misuse(`${slug} has no finding ${id}. Its findings: ${ids}`);
  }
  const latest = history.reduce((a, b) => (Date.parse(b.at) < Date.parse(a.at) ? a : b));
  if (status === 'wont-fix' && (latest.severity === 'critical' || openCriticalFindings(history).length)) {
    throw refusal(`${id} is critical, so it cannot be set aside like this. Fix it, or ask a person to waive the checkpoint `
      + `that it holds up: ${uxCommand(`waive ${slug} <checkpoint> --reason <reason> --until <date>`)}`);
  }
  return { ...latest, status };
}

function recordFinding({ root, args: [slug], options }) {
  const CONTENT = ['severity', 'nodes', 'evidence', 'recommendation'];
  readFeature(root, slug);
  const isChange = options.id !== undefined;
  const [wanted, excluded] = isChange ? [['status'], CONTENT] : [CONTENT, ['status']];
  requireOptions(options, wanted);
  const wrong = excluded.find((name) => options[name] !== undefined);
  if (wrong) {
    throw misuse(`--${wrong} ${isChange ? 'cannot be changed: record a new finding' : 'needs --id: a new finding is open'}`);
  }

  const findings = readRecords(recordDir(root, slug, 'findings'), findingSchema).records.map(({ data }) => data);
  const finding = isChange
    ? changeFinding(slug, findings, options)
    : addFinding(root, slug, new Set(findings.map(({ id }) => id)), options);
  const file = saveRecord(root, slug, 'findings', { ...finding, schema: 'ux/finding@1', feature: slug, at: now() });
  return [`Recorded ${finding.id} for ${slug}: ${finding.severity}, ${finding.status}`, `Record: ${file}`];
}

module.exports = { recordFinding };
