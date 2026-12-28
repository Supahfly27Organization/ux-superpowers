'use strict';

const { PROJECT, loadFeature, loadProject } = require('../lib/artifacts.cjs');
const { deriveFeature, deriveProject } = require('../lib/derive.cjs');
const { FILE_PREFIX } = require('../lib/events.cjs');
const { openCriticalFindings } = require('../lib/gates.cjs');
const { readRecords } = require('../lib/records.cjs');
const { assertRequestable, assertWaivable, createRequest, openRejections } = require('../lib/requests.cjs');
const { beyondSignature, bullets, recordDir } = require('../lib/support.cjs');
const findingSchema = require('../../schemas/finding.schema.json');

const HEADINGS = {
  approve: () => 'APPROVAL REQUEST',
  waive: ({ until }) =>
    `WAIVER REQUEST. This is not an approval: until ${until}, work goes on without passing this checkpoint`,
  exception: ({ until }) =>
    `EXCEPTION REQUEST. This is not an approval: until ${until}, the emergency may go out and its checks are owed`,
};

function describeCovered(nodes, id) {
  if (id.startsWith(FILE_PREFIX)) return id.slice(FILE_PREFIX.length);
  const { file, data } = nodes.get(id);
  return data.title ? `${id} "${data.title}" in ${file}` : `${id} in ${file}`;
}

/** Everything the person who signs needs to see, then the code. */
function ask(root, { feature, checkpoint, kind, ...terms }) {
  const { code, covers, expires } = createRequest(root, { feature, checkpoint, kind, ...terms });
  const isProject = feature === PROJECT;
  const { nodes } = isProject ? loadProject(root) : loadFeature(root, feature);
  const status = isProject ? deriveProject(root) : deriveFeature(root, feature);
  const { records } = readRecords(recordDir(root, feature, 'findings'), findingSchema);
  const section = (title, lines) => (lines.length ? ['', title, ...bullets(lines)] : []);
  const covered = Object.keys(covers).map((id) => describeCovered(nodes, id));
  const critical = openCriticalFindings(records.map(({ data }) => data));
  const missing = beyondSignature(status.checkpoints[checkpoint].missing)
    .filter((text) => !critical.some(({ id }) => text.includes(id)));

  return [
    HEADINGS[kind](terms),
    `Checkpoint: ${checkpoint} of ${feature}`,
    ...(terms.reason ? [`Reason: ${terms.reason}`] : []),
    ...section('Covers:', covered.length ? covered : ['nothing yet: it ends as soon as something is added']),
    ...section('Confirming overrides the earlier rejection of this same content:',
      openRejections(root, feature, checkpoint, covers).map(({ data }) => `${data.reason} (${data.approver.id}, ${data.at})`)),
    ...section('Open critical findings:', critical.map((finding) =>
      `${finding.id} (${finding.nodes.join(', ') || feature}): ${finding.evidence}. Recommended: ${finding.recommendation}`)),
    ...section(kind === 'approve'
      ? 'Still missing, which this decision does not settle:'
      : 'Not done, and let through by this decision:', missing),
    '',
    'Show all of this to the person who decides. Only that person can confirm, by typing:',
    `  /ux-superpowers:approve ${code}`,
    'or refuse, by typing:',
    `  /ux-superpowers:reject ${code} <reason>`,
    `The code works once, for exactly this content, until ${expires}.`,
  ];
}

const request = ({ root, args: [feature, checkpoint] }) => ask(root, { feature, checkpoint, kind: 'approve' });

function waive({ root, args: [feature, checkpoint], options: { reason, until } }) {
  const terms = { feature, checkpoint, kind: 'waive' };
  assertRequestable(root, terms);
  assertWaivable(root, terms);
  return ask(root, { ...terms, reason, until });
}

const requestException = ({ root, args: [feature], options: { reason, until } }) =>
  ask(root, { feature, checkpoint: 'verified', kind: 'exception', reason, until });

module.exports = { request, requestException, waive };
