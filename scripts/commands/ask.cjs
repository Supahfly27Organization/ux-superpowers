'use strict';

const { PROJECT, loadFeature, loadProject } = require('../lib/artifacts.cjs');
const { FILE_PREFIX } = require('../lib/events.cjs');
const { assertRequestable, assertWaivable, createRequest, openRejections, openRequest } = require('../lib/requests.cjs');
const { bullets, describeNeed, isSettledByApproval, listWaits } = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');

/** What each kind of request is, what happens to unmet needs, and what ends the decision. */
const KINDS = {
  approve: {
    heading: 'APPROVAL REQUEST',
    covers: 'Covers:',
    findings: 'Open critical findings:',
    rejections: 'Confirming overrides the earlier rejection of this same content:',
    unmet: 'Still missing, which this decision does not settle:',
    end: () => 'It ends when something it covers changes, or something that this depends on.',
  },
  waive: {
    heading: 'WAIVER REQUEST. This is not an approval: work goes on although this checkpoint has not passed.',
    covers: 'Covers:',
    findings: 'Open critical findings, let through by this decision:',
    rejections: 'Let through although a person or an agent rejected this same content:',
    unmet: 'Not met, and let through by this decision:',
    end: (until) => `It ends on ${until}, or earlier when something it covers is added, changed or removed, `
      + 'or a new critical finding is recorded.',
  },
  exception: {
    heading: 'EXCEPTION REQUEST. This is not an approval: the emergency may go out, and its checks are owed.',
    covers: 'The content now, for information. The exception is not bound to it:',
    findings: 'Open critical findings, let through by this decision:',
    rejections: 'Let through although a person or an agent rejected this same content:',
    unmet: 'Not met, and let through by this decision:',
    end: (until) => `It holds until ${until}, whatever changes in the design, the code or the findings.`,
  },
};

/** Needs with a section of their own. The section about rejections shows the reasons. */
const OWN_SECTION = ['finding', 'changed', 'suspect', 'removed', 'rejected'];

const section = (title, lines) => (lines.length ? ['', title, ...bullets(lines)] : []);

function describeCovered(nodes, id) {
  if (id.startsWith(FILE_PREFIX)) return cleanText(id.slice(FILE_PREFIX.length));
  const { file, data } = nodes.get(id);
  return `${cleanText(id)}${data.title ? ` "${cleanText(data.title)}"` : ''} in ${cleanText(file)}`;
}

/** The sentences about everything that has no section of its own. */
function describeUnmet(kind, needs) {
  const waits = ({ id, waitsFor }) => `${cleanText(id)} waits for ${listWaits(waitsFor)}: settle that first`;
  if (kind !== 'approve') {
    return needs.filter((need) => !OWN_SECTION.includes(need.kind)).map(describeNeed);
  }
  return needs.filter((need) => need.kind !== 'finding' && !isSettledByApproval(need))
    .map((need) => (need.waitsFor?.length ? waits(need) : describeNeed(need)));
}

/** Everything the person who signs needs to see, then the code. It says exactly what the code is bound to. */
function describe(root, { code, feature, checkpoint, kind, covers, shown, reason, until, expires }) {
  const words = KINDS[kind];
  const { nodes } = feature === PROJECT ? loadProject(root) : loadFeature(root, feature);
  const covered = Object.keys(covers).map((id) => describeCovered(nodes, id));
  const isEmpty = !covered.length && kind === 'waive';
  const idsOf = (name) => shown.needs.filter((need) => need.kind === name).map(({ id }) => cleanText(id));
  const settled = kind === 'approve' ? shown.needs.filter((need) => need.kind === 'held' && isSettledByApproval(need)) : [];

  return [
    words.heading,
    `Checkpoint: ${checkpoint} of ${feature}`,
    ...(kind === 'approve' ? [] : [`Reason: ${cleanText(reason, 1000)}`]),
    words.end(until),
    ...section(words.covers, isEmpty ? ['nothing yet: it ends as soon as something is added'] : covered),
    ...section('Changed since the last decision:', idsOf('changed')),
    ...section('Removed since the last decision:', idsOf('removed')),
    ...section('Not changed, but depends on something that changed:', idsOf('suspect')),
    ...section('Approved before, waiting only for others in this list, and settled by this approval:',
      settled.map(({ id }) => cleanText(id))),
    ...section(words.rejections, openRejections(root, feature, checkpoint, covers).map(({ data }) =>
      `${cleanText(data.reason)} (${cleanText(data.approver.id)}, ${data.at})`)),
    ...section(words.findings, shown.findings.map(({ id, nodes: about, evidence, recommendation }) =>
      `${cleanText(id)} (${cleanText(about.join(', ')) || feature}): ${cleanText(evidence)}. `
        + `Recommended: ${cleanText(recommendation)}`)),
    ...section(words.unmet, describeUnmet(kind, shown.needs)),
    ...section('The policy never waives these (neverWaive in config.json), but an exception lets them through:',
      shown.exempt.map((name) => cleanText(name))),
    '',
    'Show all of this to the person who decides. Only that person can confirm, by typing:',
    `  /ux-superpowers:approve ${code}`,
    'or refuse, by typing:',
    `  /ux-superpowers:reject ${code} <reason>`,
    `The code works once, and only while everything above is still the same, until ${expires}.`,
  ];
}

const ask = (root, terms) => describe(root, openRequest(root, createRequest(root, terms).code));

const request = ({ root, args: [feature, checkpoint] }) => ask(root, { feature, checkpoint, kind: 'approve' });

const show = ({ root, args: [code] }) => describe(root, openRequest(root, code));

function waive({ root, args: [feature, checkpoint], options: { reason, until } }) {
  const terms = { feature, checkpoint, kind: 'waive' };
  assertRequestable(root, terms);
  assertWaivable(root, terms);
  return ask(root, { ...terms, reason, until });
}

const requestException = ({ root, args: [feature], options: { reason, until } }) =>
  ask(root, { feature, checkpoint: 'verified', kind: 'exception', reason, until });

module.exports = { request, requestException, show, waive };
