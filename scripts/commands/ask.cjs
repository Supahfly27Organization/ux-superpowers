'use strict';

const { PROJECT, limitErrors, loadFeature, loadProject } = require('../lib/artifacts.cjs');
const { CHECKPOINTS, latest, leftFindings, openOtherFindings } = require('../lib/gates.cjs');
const { FILE_PREFIX } = require('../lib/events.cjs');
const { describeProblem, isError, lint } = require('../lib/lint.cjs');
const { assertRequestable, assertWaivable, createRequest, openRejections, openRequest } = require('../lib/requests.cjs');
const {
  LEFT_FINDINGS, bullets, describeFinding, describeLeftFinding, describeNeed, describeWaits, isSettledByApproval, readFolder,
} = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');

/** What each kind of request is, what happens to unmet needs, and what ends the decision. */
const KINDS = {
  approve: {
    heading: 'APPROVAL REQUEST',
    covers: 'Covers:',
    findings: 'Open critical findings:',
    rejections: 'Confirming overrides the earlier rejection of this same content:',
    unmet: 'Still missing, which this decision does not settle:',
    end: () => 'It ends when something it covers changes, or something that this depends on, '
      + 'except an item that is signed at a later checkpoint.',
  },
  waive: {
    heading: 'WAIVER REQUEST. This is not an approval: work goes on although this checkpoint has not passed.',
    covers: 'Covers:',
    findings: 'Open critical findings, let through by this decision:',
    rejections: 'Let through although a person or an agent rejected this same content:',
    unmet: 'Not met, and let through by this decision:',
    end: (until) => `It ends on ${until}, or earlier when something it covers is added, changed or removed, `
      + 'or a new critical finding is recorded, or the type of work changes.',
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
const OWN_SECTION = ['blocked', 'finding', 'changed', 'suspect', 'removed', 'rejected'];

const section = (title, lines) => (lines.length ? ['', title, ...bullets(lines)] : []);

function describeCovered(nodes, id, { own }) {
  if (id.startsWith(FILE_PREFIX)) {
    return `${cleanText(id.slice(FILE_PREFIX.length))}${own === 'missing' ? ' (does not exist)' : ''}`;
  }
  const { file, data } = nodes.get(id);
  return `${cleanText(id)}${data.title ? ` "${cleanText(data.title)}"` : ''} in ${cleanText(file)}`;
}

/** The sentences about everything that has no section of its own. */
function describeUnmet(kind, needs) {
  if (kind !== 'approve') {
    return needs.filter((need) => !OWN_SECTION.includes(need.kind)).map((need) => describeNeed(need, needs));
  }
  return needs.filter((need) => need.kind !== 'finding' && !isSettledByApproval(need)).map((need) => {
    if (!need.waitsFor?.length) return describeNeed(need, needs);
    const hint = need.waitsFor.includes(need.id) ? '' : ': settle that first';
    return `${cleanText(need.id)} ${describeWaits(need, needs)}${hint}`;
  });
}

/** The covered items without a decision, or none when nothing here was decided before. */
function newItems(covers, needs) {
  const idsOf = (...kinds) => needs.filter(({ kind }) => kinds.includes(kind)).map(({ id }) => id);
  const fresh = idsOf('signature', 'draft');
  const undecided = [...fresh, ...idsOf('duplicate')];
  const hasDecision = idsOf('removed').length > 0 || Object.keys(covers).some((id) => !undecided.includes(id));
  return hasDecision ? fresh : [];
}

/** The latest result of each check that the checkpoint needs, and whether its reviewer was somebody else. */
function describeReviews(checkpoint, evidence) {
  return CHECKPOINTS[checkpoint].needs.flatMap(({ name }) => {
    const records = evidence.filter(({ check }) => name && check === name);
    if (!records.length) return [];
    const { verdict, producer, details } = latest(records);
    const reason = details?.reason ? `, because ${cleanText(details.reason)}` : '';
    return `${name} by ${cleanText(producer.role)}: ${verdict}. Independence: `
      + `${cleanText(details?.independence) || 'not recorded'}${reason}`;
  });
}

/**
 * The errors that lint finds and that the needs, which are shown as well, do not say already. Or why it could
 * not run. They stop nothing, and the code is not bound to them.
 */
function describeLint(root, feature, needs) {
  const isSaid = ({ id, file, message }) => needs.some((need) => need.id === (id ?? file) && need.message.endsWith(message));
  try {
    const errors = lint(root, feature).filter((problem) => isError(problem) && !isSaid(problem));
    return limitErrors(errors.map(describeProblem));
  } catch (error) {
    return [`The check could not run: ${cleanText(error.message)}`];
  }
}

/** Everything the person who signs needs to see, then the code. It says exactly what the code is bound to. */
function describe(root, { code, feature, checkpoint, kind, covers, shown, reason, until, expires }) {
  const words = KINDS[kind];
  const { nodes } = feature === PROJECT ? loadProject(root) : loadFeature(root, feature);
  const dataIn = (folder) => readFolder(root, feature, folder).map(({ data }) => data);
  const covered = Object.entries(covers).map(([id, value]) => describeCovered(nodes, id, value));
  const isEmpty = !covered.length && kind === 'waive';
  const idsOf = (name) => shown.needs.filter((need) => need.kind === name).map(({ id }) => cleanText(id));
  /** The IDs that the checkpoint covered before, of nodes that exist or that do not. */
  const goneIds = (exists) => shown.needs.filter((need) => need.kind === 'removed' && nodes.has(need.id) === exists)
    .map(({ id }) => cleanText(id));
  const settled = kind === 'approve' ? shown.needs.filter((need) => need.kind === 'held' && isSettledByApproval(need)) : [];

  return [
    words.heading,
    `Checkpoint: ${checkpoint} of ${feature}`,
    ...(kind === 'approve' ? [] : [`Reason: ${cleanText(reason, 1000)}`]),
    words.end(until),
    ...section('Open this page in a browser. It shows every token and every component:',
      feature === PROJECT && nodes.has('DOC-system-root') ? [cleanText(nodes.get('DOC-system-root').file)] : []),
    ...section(words.covers, isEmpty ? ['nothing yet: it ends as soon as something is added'] : covered),
    ...section('New since the last decision:', newItems(covers, shown.needs).map((id) => cleanText(id))),
    ...section('Changed since the last decision:', idsOf('changed')),
    ...section('Removed since the last decision:', goneIds(false)),
    ...section('No longer part of this checkpoint:', goneIds(true)),
    ...section('Not changed, but depends on something that changed:', idsOf('suspect')),
    ...section('Approved before, waiting only for others in this list, and settled by this approval:',
      settled.map(({ id }) => cleanText(id))),
    ...section(words.rejections, openRejections(root, feature, checkpoint, covers).map(({ data }) =>
      `${cleanText(data.reason)} (${cleanText(data.approver.id)}, ${data.at})`)),
    ...section('Reviews, as of now:', describeReviews(checkpoint, dataIn('evidence'))),
    ...section(words.findings, shown.findings.map(describeFinding)),
    ...section('Other open findings, as of now:', openOtherFindings(dataIn('findings')).map(describeFinding)),
    ...section(LEFT_FINDINGS, leftFindings(dataIn('findings')).map(describeLeftFinding)),
    ...section(`From "ux lint ${feature}", for information:`, describeLint(root, feature, shown.needs)),
    ...section(words.unmet, describeUnmet(kind, shown.needs)),
    ...section('Still in the way, and this decision does not change it:',
      kind === 'approve' ? [] : shown.needs.filter((need) => need.kind === 'blocked').map(({ message }) => cleanText(message))),
    ...section('The policy never waives these (neverWaive in config.json), but an exception lets them through:',
      shown.exempt.map((name) => cleanText(name))),
    '',
    'Show all of this to the person who decides. Only that person can confirm, by typing:',
    `  /ux-superpowers:approve ${code}`,
    'or refuse, by typing:',
    `  /ux-superpowers:reject ${code} <reason>`,
    `The code works once, until ${expires}, while the content it covers, the missing points and the critical findings stay the same.`,
    'Reviews and other findings that are recorded later do not end it. Run the request again to see them.',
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
