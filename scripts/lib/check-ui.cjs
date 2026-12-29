'use strict';

const path = require('node:path');
const { hashProjectFile } = require('./artifacts.cjs');
const { handover, isHeldWithout, judges, speakers } = require('./check-claims.cjs');
const { statusCommand } = require('./check-repairs.cjs');
const { DESIGNED, REPAIRS, VERIFIED_CHECKS, isSettled } = require('./gates.cjs');
const { openIssues, unknownLevel } = require('./mapping.cjs');
const { docsFolder } = require('./merge-base.cjs');
const { CI_GUIDE, fileKeys, pathKey, quotedPath, uxCommand } = require('./paths.cjs');
const { readFolder } = require('./support.cjs');

const INCLUDE_IT = 'Add it to ui.include in config.json, or take it out of ui.exclude';

const once = (load) => {
  const known = new Map();
  return (key) => {
    if (!known.has(key)) known.set(key, load(key));
    return known.get(key);
  };
};

// ---- Files that are not checked

/** Files that are meant to be UI and that the check does not see. */
function uncheckedWarnings(root, { changed, renamed }, head, isUi) {
  const moved = [...renamed]
    .filter(([from, to]) => isUi(from) && !isUi(to))
    .map(([from, to]) => `${to}: renamed from the UI file ${from}, and ui.include does not match the new name, `
      + `so it is not checked. ${INCLUDE_IT}`);
  const listed = new Set([head.shared, ...[...head.features.values()].map(({ files }) => files)]
    .flatMap((files) => [...files.keys()]));
  const missed = changed
    .filter(({ path: file, status }) => status !== 'D' && !isUi(file) && listed.has(pathKey(path.join(root, file))))
    .map(({ path: file }) => `${file}: a component contract lists this file and ui.include does not match it, `
      + `so it is not checked. ${INCLUDE_IT}`);
  return [...moved, ...missed];
}

// ---- What holds a file back

/** What keeps a feature from releasing its code: the code gate, or else the verification. */
function featureIssue(root, slug, head) {
  const [before] = openIssues(root, { kind: 'feature', features: [slug], components: [] }, head.cache);
  if (before) return before;
  const { verified } = head.status(slug).checkpoints;
  if (isSettled(verified)) return null;
  const message = `The feature ${slug} is not verified: its verified checkpoint is ${verified.status}. ${verified.missing[0]}`;
  return { message, next: statusCommand(slug), isVerification: true };
}

/**
 * The hint that a repair can be retired, or nothing. It holds only if designed work or the project
 * claims every UI file of the repair: without that, retiring it would leave a changed file that
 * nothing checks. Another repair is no reason, because the same hint would remove that one too. Nor
 * may a feature go that was designed work before this change: its claims would still be lost.
 */
function retireHint(slug, ui, head, before) {
  const isOffered = REPAIRS.includes(head.features.get(slug).changeType)
    && !DESIGNED.includes(before.features.get(slug)?.changeType)
    && ui.every((item) => item.status === 'D' || !item.claims.includes(slug) || isHeldWithout(slug, item, head));
  return isOffered ? `. If this fix is finished, you can retire it instead by removing ${docsFolder(slug)}/. `
    + `See "Bug fixes and refactors" in ${CI_GUIDE}` : '';
}

// ---- What covers a file

/** True when a later result of the same check in `evidence` is no pass. It counts until there is a new pass. */
const isFailedSince = (record, evidence) => evidence.some((other) => other.check === record.check && other.verdict !== 'pass'
  && !(Date.parse(other.at) < Date.parse(record.at)));

/** The files that current, passing evidence of the verification names. */
function verifiedFiles(root, slug, head) {
  const evidence = readFolder(root, slug, 'evidence').map(({ data }) => data)
    .filter((data) => VERIFIED_CHECKS.includes(data.check));
  const { nodes } = head.features.get(slug);
  const hashOf = once((file) => hashProjectFile(root, file));
  const isCurrent = (record) => Object.entries(record.covers).every(([id, own]) => nodes.get(id)?.own === own)
    && Object.entries(record.sources).every(([file, hash]) => hashOf(file) === hash);
  return new Set(evidence
    .filter((record) => record.verdict === 'pass' && !isFailedSince(record, evidence) && isCurrent(record))
    .flatMap((record) => Object.keys(record.sources))
    .flatMap((file) => fileKeys(root, file)));
}

/**
 * True when a person has let the verification pass for this file. A waiver releases the files that its
 * record names. An exception releases what its emergency alone claims.
 */
function isReleased(root, item, slug, head) {
  if (head.status(slug).checkpoints.verified.status !== 'waived') return false;
  if (head.hasException(slug) && speakers(item, head).every((other) => other === slug)) return true;
  const names = ([name, { own }]) => name.startsWith('file:')
    && fileKeys(root, name.slice(5)).includes(item.key) && own === hashProjectFile(root, item.file);
  const { changeType } = head.features.get(slug);
  return readFolder(root, slug, 'decisions').some(({ data }) => data.decision === 'waive' && data.checkpoint === 'verified'
    && data.changeType === changeType
    && data.approver.type === 'human' && Date.parse(data.expires) > Date.now() && Object.entries(data.covers).some(names));
}

/** True when the content of the file has been checked, or a person has released it. */
function isCovered(root, item, head, namedBy) {
  const claims = speakers(item, head);
  if (claims.some((slug) => isReleased(root, item, slug, head))) return true;
  // A shared component belongs to no feature, so the evidence of any of them counts.
  const witnesses = item.components.length
    ? speakers({ claims: [...head.features.keys()] }, head) : claims;
  return witnesses.some((slug) => namedBy(slug).has(item.key));
}

// ---- Messages

function uncoveredMessage({ file }, slug) {
  const command = `evidence ${slug ?? '<feature>'} engineering-tests --verdict <verdict> --source ${quotedPath(file)} `
    + '--by <role>:<agent-id>';
  return `${file}: changed but not covered by the verification: no current, passing evidence names it. `
    + `Next: ${uxCommand(command)}`;
}

function lostMessage(file, { kind, name, type }) {
  const noun = kind === 'feature' ? 'feature' : 'component';
  const keep = type ? `Set changeType in ${docsFolder(name)}/feature.json back to ${type}` : `Keep the claim of the ${noun}`;
  return `${file}: was part of the ${kind} ${name}, which this change takes away from it. ${keep}, or remove the `
    + `file with the ${noun}. To hand the file over, list it in a component contract of a feature or of the project, `
    + 'and have its handoff or the foundation approved, or hand the claim over in a pull request of its own first. '
    + `Next: ${statusCommand()}`;
}

const takenMessage = (file, { kind, name }, takers) =>
  `${file}: moved from the ${kind} ${name} to ${takers.join(' and ')}. Check that this is meant`;

function unknownMessage(file) {
  return `${file}: this UI file belongs to no feature. Add it to the sources in a feature.json, or create the feature. `
    + `Next: ${uxCommand('feature <slug> --title <title> --type <type>')}`;
}

const unlistedMessage = (file, slug) =>
  `${file}: this new UI file is in no component contract, so no approval names it. List it under files in a PCMP node of a `
    + `feature, and have its handoff approved. Next: ${statusCommand(slug)}`;

// ---- The judgement

/** Judges each changed UI file. `report(level, message)` files the finding as an error or a warning. */
function checkUi(root, ui, change, head, config, report) {
  const issueOf = once((slug) => {
    const issue = featureIssue(root, slug, head);
    return issue?.isVerification ? { ...issue, next: `${issue.next}${retireHint(slug, ui, head, change.before)}` } : issue;
  });
  const namedBy = once((slug) => verifiedFiles(root, slug, head));
  const touched = new Set([...head.features.keys()].filter((slug) =>
    change.changed.some(({ path: file }) => file.startsWith(`${docsFolder(slug)}/`))));
  const arrived = new Set(change.renamed.values());

  for (const item of ui) {
    const { file, status, components } = item;
    const speaking = speakers(item, head);
    const { lost, takers } = handover(root, item, head, change);
    for (const claim of lost) {
      if (takers.length) report('warn', takenMessage(file, claim, takers));
      else report(config.enforcement, lostMessage(file, claim));
    }
    if (!components.length && !speaking.length) {
      // Deleting a file that nothing claims leaves no unknown UI behind.
      if (status !== 'D' && !lost.length) report(unknownLevel(config), unknownMessage(file));
      continue;
    }
    // What a repair may not add is an error already.
    const designer = speaking.find((slug) => !head.isRepair(slug));
    if (status === 'A' && !arrived.has(file) && designer && !components.length
      && !speaking.some((slug) => head.features.get(slug).files.has(item.key))) {
      report('warn', unlistedMessage(file, designer));
    }
    const issues = judges(item, head, touched).map(issueOf).filter(Boolean);
    if (components.length) {
      issues.push(...openIssues(root, { kind: 'component', features: [], components }, head.cache));
    }
    for (const { message, next } of issues) report(config.enforcement, `${file}: ${message}. Next: ${next}`);
    if (!issues.length && status !== 'D' && !isCovered(root, item, head, namedBy)) {
      report(config.enforcement, uncoveredMessage(item, speaking[0]));
    }
  }
}

module.exports = { checkUi, isFailedSince, uncheckedWarnings };
