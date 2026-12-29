'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const { PROJECT, featureDir, featureSlugs, loadFeature } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { findObstacle, layout, toRel, uxCommand } = require('./paths.cjs');
const { checkRecord, readRecords, writeRecord } = require('./records.cjs');
const { cleanText } = require('./text.cjs');
const { MAX_CAUSES } = require('./waits-for.cjs');

// What the commands and the typed decisions share.

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
/** The schema of the records in each folder. */
const SCHEMAS = {
  decisions: require('../../schemas/decision.schema.json'),
  evidence: require('../../schemas/evidence.schema.json'),
  findings: require('../../schemas/finding.schema.json'),
};

/** An error whose message is for the user. The command line exits with `exitCode`. */
const failure = (exitCode, message) => Object.assign(new Error(message), { exitCode });
/** A rule of the workflow is not met. */
const refusal = (message) => failure(1, message);
/** Wrong usage, or files that cannot be read. */
const misuse = (message) => failure(2, message);

/** Also true for text without a visible character. */
const isBlank = (text) => typeof text !== 'string' || !cleanText(text);
// 256 is a multiple of 32, so every character is equally likely.
const randomChars = (length) => [...crypto.randomBytes(length)].map((byte) => ALPHABET[byte % ALPHABET.length]).join('');

const bullets = (lines, indent = '  ') => lines.map((line) => `${indent}- ${line}`);
const now = () => new Date().toISOString();

function assertOneOf(name, value, allowed) {
  if (!allowed.includes(value)) throw misuse(`${name} "${cleanText(value)}" is not known. Use one of ${allowed.join(', ')}`);
}

function requireOptions(options, names) {
  const missing = names.find((name) => (Array.isArray(options[name]) ? options[name].every(isBlank) : isBlank(options[name])));
  if (missing) throw misuse(`--${missing} is missing`);
}

function newId(kind, slug, taken) {
  for (;;) {
    const id = `${kind}-${slug}-${randomChars(4)}`;
    if (!taken.has(id)) return id;
  }
}

/** A record folder of a feature or of the project. */
const recordDir = (root, owner, folder) =>
  path.join(owner === PROJECT ? layout(root).project : featureDir(root, owner), folder);

/** The content of feature.json. Throws when the feature does not exist or the file cannot be used. */
function readFeature(root, slug) {
  // Not a test on disk: Windows and macOS also find "Checkout" there, and records need the exact name.
  const names = featureSlugs(root);
  if (!names.includes(slug)) {
    const meant = names.find((name) => name.toLowerCase() === String(slug).toLowerCase());
    throw misuse(`There is no feature "${cleanText(slug)}". `
      + (meant ? `Use the exact name: ${meant}` : `See the features with: ${uxCommand('status')}`));
  }
  const { feature, invalid } = loadFeature(root, slug);
  if (feature) return feature;
  // Nobody can repair a file in a folder that is locked.
  const obstacle = findObstacle([featureDir(root, slug)]);
  if (obstacle) throw misuse(`The feature ${slug} cannot be used. Repair ${toRel(root, obstacle.path)}: ${obstacle.why}`);
  const file = toRel(root, path.join(featureDir(root, slug), 'feature.json'));
  const problems = invalid.filter((problem) => problem.file === file).map(({ message }) => message);
  throw misuse(`The feature ${slug} cannot be used. Repair ${file}: ${problems.join('; ')}`);
}

/** Throws when readers would refuse this record. One invalid file keeps a whole feature from passing. */
function assertValidRecord(folder, record) {
  const errors = checkRecord(SCHEMAS[folder], record);
  if (errors.length) throw misuse(`Nothing was recorded, because the record would not be valid: ${errors.join('; ')}`);
}

/** The valid records in a folder of a feature or of the project, as {file, data}. */
const readFolder = (root, owner, folder) => readRecords(recordDir(root, owner, folder), SCHEMAS[folder]).records;

/** Writes a record and returns its path relative to the root. */
function saveRecord(root, owner, folder, record) {
  assertValidRecord(folder, record);
  const dir = recordDir(root, owner, folder);
  return toRel(root, path.join(dir, writeRecord(dir, record)));
}

const NODE_NEEDS = ['signature', 'draft', 'removed', 'changed', 'suspect', 'held', 'rejected'];

/** True when an approval of the checkpoint settles the need. `waitsFor` names what it would not settle. */
const isSettledByApproval = ({ kind, waitsFor = [] }) => NODE_NEEDS.includes(kind) && !waitsFor.length;

const listWaits = (ids) => `${cleanText(ids.join(', '))}${ids.length < MAX_CAUSES ? '' : ', and possibly more'}`;

/** What an item of a checkpoint waits for, to follow its ID. `needs` are all needs of the checkpoint. */
function describeWaits({ id, waitsFor }, needs) {
  if (!waitsFor.includes(id)) return `waits for ${listWaits(waitsFor)}`;
  // An item that waits for itself is in a cycle, or between two. Items that wait for each other share one.
  const isInSameCycle = (other) => needs.some((need) => need.id === other && need.waitsFor?.includes(id));
  const others = waitsFor.filter((other) => other !== id);
  const members = others.filter(isInSameCycle);
  const outside = others.filter((other) => !isInSameCycle(other));
  const cycle = members.length
    ? `forms a cycle with ${listWaits(members)}, which`
    : 'is in a dependency cycle or depends on one, which';
  return `${cycle} has to be broken${outside.length ? `, and waits for ${listWaits(outside)}` : ''}`;
}

/** The sentence about one of the needs of a checkpoint. That of a new item does not say yet what else it waits for. */
function describeNeed(need, needs) {
  const more = need.kind === 'draft' && need.waitsFor?.length ? `. It also ${describeWaits(need, needs)}` : '';
  return cleanText(need.message, 600) + more;
}

/** Up to this many nodes of one kind with the same state are named one by one. */
const MAX_ALIKE = 3;

/**
 * The sentences about the needs of a checkpoint. When they say the same of many nodes of one kind, one
 * sentence stands for all of them.
 */
function describeNeeds(needs) {
  const kindOf = ({ kind, id }) => (NODE_NEEDS.includes(kind) ? /^[A-Z]+(?=-)/.exec(id)?.[0] : undefined);
  const items = needs.map((need) => ({ need, text: describeNeed(need, needs), kind: kindOf(need) }));
  const alike = Map.groupBy(items, ({ need, text, kind }) => (kind ? `${kind} ${text.replaceAll(need.id, '')}` : text));
  return [...alike.values()].flatMap((group) => {
    const [{ kind, text }, ...others] = group;
    if (!kind || group.length <= MAX_ALIKE) return group.map((item) => item.text);
    return [`${text}. The same goes for ${others.length} more ${kind}, such as ${others.slice(0, 2).map(({ need }) => need.id).join(', ')}`];
  });
}

/** One line about a finding: what was seen and what to do. */
const describeFinding = ({ id, severity, nodes, evidence, recommendation }) =>
  `${cleanText(id)}, ${severity} (${cleanText(nodes.join(', ')) || 'this feature'}): ${cleanText(evidence)}. `
    + `Recommended: ${cleanText(recommendation)}`;

/** The heading and the lines for the findings of `leftFindings`. */
const LEFT_FINDINGS = 'Critical and major findings left as they are (wont-fix):';
const describeLeftFinding = (finding) => `${describeFinding(finding)}. ${isBlank(finding.reason)
  ? 'It does not say which person decided it, so it counts as open' : `Decided: ${cleanText(finding.reason)}`}`;

/** True for the need that says why an existing waiver of the checkpoint does not count. Nobody has to settle it. */
const isWaiverNote = ({ kind, id }, checkpoint) => kind === 'requirement' && id === checkpoint;

/** True when an agent may approve this checkpoint. The foundation is not in the policy: it always needs a person. */
function isOpenToAgents(root, checkpoint) {
  const { config, errors } = loadConfig(root);
  return !errors.length && config.approvals[checkpoint] === 'agent';
}

module.exports = {
  LEFT_FINDINGS, assertOneOf, assertValidRecord, bullets, describeFinding, describeLeftFinding, describeNeed, describeNeeds, describeWaits,
  isBlank, isOpenToAgents, isSettledByApproval, isWaiverNote, misuse, newId, now, randomChars, readFeature, readFolder, recordDir, refusal,
  requireOptions, saveRecord,
};
