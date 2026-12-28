'use strict';

const path = require('node:path');
const { featureDir, hashProjectFile } = require('./artifacts.cjs');
const { SETTLED, statusCommand } = require('./check-repairs.cjs');
const { CHECKPOINTS, DESIGNED, REPAIRS } = require('./gates.cjs');
const { isUiFile, openIssues } = require('./mapping.cjs');
const { docsFolder } = require('./merge-base.cjs');
const { matchGlob, pathKey, uxCommand } = require('./paths.cjs');
const { readRecords } = require('./records.cjs');
const decisionSchema = require('../../schemas/decision.schema.json');
const evidenceSchema = require('../../schemas/evidence.schema.json');

const VERIFIED_CHECKS = CHECKPOINTS.verified.needs.map((need) => need.name).filter(Boolean);
const INCLUDE_IT = 'Add it to ui.include in config.json, or take it out of ui.exclude';

const once = (load) => {
  const known = new Map();
  return (key) => {
    if (!known.has(key)) known.set(key, load(key));
    return known.get(key);
  };
};

// ---- Who claims a file

/** `files` is a set or map with the path keys of the component files. */
const isClaimed = ({ sources, files }, file, key) => files.has(key) || sources.some((glob) => matchGlob(file, glob));

/** Every changed UI file with the features that claim it, by their sources or by a component. */
function uiChanges(root, changed, head, { ui }) {
  return changed.filter(({ path: file }) => isUiFile(file, ui)).map(({ path: file, status }) => {
    const key = pathKey(path.join(root, file));
    const claims = [...head.features].filter(([, feature]) => isClaimed(feature, file, key)).map(([slug]) => slug);
    return { file, status, key, claims, components: head.shared.get(key) ?? [] };
  });
}

/** An audit changes nothing, so it does not speak for a file. */
const speakers = ({ claims }, head) => claims.filter((slug) => head.features.get(slug).changeType !== 'audit');

/**
 * The designed features that claimed a file which still exists, and no longer do. A shared component
 * that owns it now has taken it over.
 */
function lostClaims(root, { file, status, components }, head, { before, renamed }, speaking) {
  const previous = [...renamed].find(([, to]) => to === file)?.[0] ?? (status === 'A' ? null : file);
  if (status === 'D' || !previous || components.length) return [];
  const key = pathKey(path.join(root, previous));
  return [...before.features]
    .filter(([slug, { changeType }]) => DESIGNED.includes(changeType) && !speaking.includes(slug))
    .filter(([, old]) => isClaimed({ ...old, files: new Set(old.files.map((item) => pathKey(path.join(root, item)))) },
      previous, key))
    .map(([slug]) => slug);
}

/** Files that are meant to be UI and that the check does not see. */
function uncheckedWarnings(root, { changed, renamed }, head, { ui }) {
  const moved = [...renamed]
    .filter(([from, to]) => isUiFile(from, ui) && !isUiFile(to, ui))
    .map(([from, to]) => `${to}: renamed from the UI file ${from}, and ui.include does not match the new name, `
      + `so it is not checked. ${INCLUDE_IT}`);
  const listed = new Set([head.shared, ...[...head.features.values()].map(({ files }) => files)]
    .flatMap((files) => [...files.keys()]));
  const missed = changed
    .filter(({ path: file, status }) => status !== 'D' && !isUiFile(file, ui) && listed.has(pathKey(path.join(root, file))))
    .map(({ path: file }) => `${file}: a component contract lists this file and ui.include does not match it, `
      + `so it is not checked. ${INCLUDE_IT}`);
  return [...moved, ...missed];
}

// ---- What holds a file back

/** What keeps a feature from releasing its code: the code gate, or else the verification. */
function featureIssue(root, slug, head) {
  const derived = { featureStatus: head.status, projectStatus: head.projectStatus };
  const [before] = openIssues(root, { kind: 'feature', features: [slug], components: [] }, derived);
  if (before) return before;
  const { status, missing } = head.status(slug).checkpoints.verified;
  if (SETTLED.includes(status)) return null;
  const message = `The feature ${slug} is not verified: its verified checkpoint is ${status}. ${missing[0]}`;
  const retire = REPAIRS.includes(head.features.get(slug).changeType)
    ? `. If this fix is finished, you can retire it instead by removing ${docsFolder(slug)}/` : '';
  return { message, next: `${statusCommand(slug)}${retire}` };
}

/** A finished repair is not asked again about a file that designed work claims. */
function judged(claims, head, touched) {
  const typeOf = (slug) => head.features.get(slug).changeType;
  if (!claims.some((slug) => DESIGNED.includes(typeOf(slug)))) return claims;
  return claims.filter((slug) => !REPAIRS.includes(typeOf(slug)) || touched.has(slug));
}

// ---- What covers a file

/** The files that current, passing evidence of the verification names. */
function verifiedFiles(root, slug, head) {
  const { records } = readRecords(path.join(featureDir(root, slug), 'evidence'), evidenceSchema);
  const evidence = records.map(({ data }) => data).filter((data) => VERIFIED_CHECKS.includes(data.check));
  const { nodes } = head.features.get(slug);
  const hashOf = once((file) => hashProjectFile(root, file));
  const isCurrent = (record) => Object.entries(record.covers).every(([id, own]) => nodes.get(id)?.own === own)
    && Object.entries(record.sources).every(([file, hash]) => hashOf(file) === hash);
  const isFailedSince = (record) => evidence.some((other) => other.check === record.check && other.verdict !== 'pass'
    && !(Date.parse(other.at) < Date.parse(record.at)));
  return new Set(evidence
    .filter((record) => record.verdict === 'pass' && !isFailedSince(record) && isCurrent(record))
    .flatMap((record) => Object.keys(record.sources))
    .map((file) => pathKey(path.join(root, file))));
}

/**
 * True when a person has let the verification pass for this file. A waiver releases the files that its
 * record names. An exception releases what its emergency alone claims.
 */
function isReleased(root, item, slug, head) {
  if (head.status(slug).checkpoints.verified.status !== 'waived') return false;
  const { records } = readRecords(path.join(featureDir(root, slug), 'decisions'), decisionSchema);
  const inForce = records.map(({ data }) => data).filter((data) =>
    data.checkpoint === 'verified' && data.approver.type === 'human' && Date.parse(data.expires) > Date.now());
  const isAlone = speakers(item, head).every((other) => other === slug);
  const names = ([name, { own }]) => name.startsWith('file:')
    && pathKey(path.join(root, name.slice(5))) === item.key && own === hashProjectFile(root, item.file);
  return inForce.some((data) => (data.decision === 'waive' && Object.entries(data.covers).some(names))
    || (data.decision === 'exception' && isAlone && head.features.get(slug).changeType === 'emergency'));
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

/** For a shell: inside double quotes it would read `$` and backticks as its own. */
const quoted = (file) => (/[$`]/.test(file) ? `'${file.replaceAll("'", "'\\''")}'` : `"${file}"`);

function uncoveredMessage({ file }, slug) {
  const command = `evidence ${slug ?? '<feature>'} engineering-tests --verdict <verdict> --source ${quoted(file)} `
    + '--by <role>:<agent-id>';
  return `${file}: changed but not covered by the verification: no current, passing evidence names it. `
    + `Next: ${uxCommand(command)}`;
}

function lostMessage(file, slug) {
  return `${file}: was part of the feature ${slug}, which this change removes. Keep the feature's claim on it, `
    + `or remove the file with the feature. Next: ${statusCommand()}`;
}

function unknownMessage(file) {
  return `${file}: this UI file belongs to no feature. Add it to the sources in a feature.json, or create the feature. `
    + `Next: ${uxCommand('feature <slug> --title <title> --type <type>')}`;
}

// ---- The judgement

/** Judges each changed UI file. `report(level, message)` files the finding as an error or a warning. */
function checkUi(root, ui, change, head, config, report) {
  const issueOf = once((slug) => featureIssue(root, slug, head));
  const namedBy = once((slug) => verifiedFiles(root, slug, head));
  const touched = new Set([...head.features.keys()].filter((slug) =>
    change.changed.some(({ path: file }) => file.startsWith(`${docsFolder(slug)}/`))));
  // ui.unknown never goes beyond enforcement, as in the hooks.
  const unknownLevel = config.ui.unknown === 'block' ? config.enforcement : config.ui.unknown;

  for (const item of ui) {
    const { file, status, claims, components } = item;
    const speaking = speakers(item, head);
    const lost = lostClaims(root, item, head, change, speaking);
    for (const slug of lost) report(config.enforcement, lostMessage(file, slug));
    if (!components.length && !speaking.length) {
      // Deleting a file that nothing claims leaves no unknown UI behind.
      if (status !== 'D' && !lost.length) report(unknownLevel, unknownMessage(file));
      continue;
    }
    const issues = judged(claims, head, touched).map(issueOf).filter(Boolean);
    if (components.length) {
      const derived = { projectStatus: head.projectStatus };
      issues.push(...openIssues(root, { kind: 'component', features: [], components }, derived));
    }
    for (const { message, next } of issues) report(config.enforcement, `${file}: ${message}. Next: ${next}`);
    if (!issues.length && status !== 'D' && !isCovered(root, item, head, namedBy)) {
      report(config.enforcement, uncoveredMessage(item, speaking[0]));
    }
  }
}

module.exports = { checkUi, uiChanges, uncheckedWarnings };
