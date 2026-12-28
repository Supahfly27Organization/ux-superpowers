'use strict';

const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PROJECT, featureDir, loadFeature } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { coversFor, deriveFeature, deriveProject } = require('./derive.cjs');
const { appendEvent, ensureLocal } = require('./events.cjs');
const { CHECKPOINTS } = require('./gates.cjs');
const { canonicalJson } = require('./hash.cjs');
const { layout, toRel, uxCommand } = require('./paths.cjs');
const { readRecords, writeRecord } = require('./records.cjs');
const { validate } = require('./schema.cjs');
const decisionSchema = require('../../schemas/decision.schema.json');

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
const CODE = /^[a-z2-7]{6}$/;
const LIFETIME_MS = 72 * 3_600_000;
const KINDS = ['approve', 'waive', 'exception'];
/** How each kind of request is called in messages. */
const NAMES = { approve: 'approval', waive: 'waiver', exception: 'exception' };
const REQUEST = {
  type: 'object',
  required: ['feature', 'checkpoint', 'kind', 'covers', 'supersedes', 'expires'],
  properties: {
    feature: decisionSchema.properties.feature,
    checkpoint: decisionSchema.properties.checkpoint,
    kind: { enum: KINDS },
    covers: decisionSchema.properties.covers,
    supersedes: decisionSchema.properties.supersedes,
    expires: decisionSchema.properties.expires,
    reason: decisionSchema.properties.reason,
    until: decisionSchema.properties.expires,
  },
};

/** An error whose message is for the user. The command line exits with `exitCode`. */
const failure = (exitCode, message) => Object.assign(new Error(message), { exitCode });
/** A rule of the workflow is not met. */
const refusal = (message) => failure(1, message);
/** Wrong usage, or files that cannot be read. */
const misuse = (message) => failure(2, message);

const isBlank = (text) => typeof text !== 'string' || !text.trim();
// 256 is a multiple of 32, so every character is equally likely.
const randomChars = (length) => [...randomBytes(length)].map((byte) => ALPHABET[byte % ALPHABET.length]).join('');

/** A record folder of a feature or of the project. */
const recordDir = (root, owner, folder) =>
  path.join(owner === PROJECT ? layout(root).project : featureDir(root, owner), folder);

/** The content of feature.json. Throws when the feature does not exist or the file cannot be used. */
function readFeature(root, slug) {
  const dir = featureDir(root, slug);
  if (!dir || !fs.existsSync(dir)) {
    throw misuse(`There is no feature "${slug}". See the features with: ${uxCommand('status')}`);
  }
  const { feature, invalid } = loadFeature(root, slug);
  if (feature) return feature;
  const file = toRel(root, path.join(dir, 'feature.json'));
  const problems = invalid.filter((problem) => problem.file === file).map(({ message }) => message);
  throw misuse(`The feature ${slug} cannot be used. Repair ${file}: ${problems.join('; ')}`);
}

// ---- Rules

/** Throws unless a person can decide this kind of thing about this checkpoint. */
function assertRequestable(root, { feature, checkpoint, kind }) {
  if (!KINDS.includes(kind)) throw misuse(`The kind of a request must be one of ${KINDS.join(', ')}`);
  if (!Object.hasOwn(CHECKPOINTS, checkpoint)) {
    throw misuse(`There is no checkpoint "${checkpoint}". Use one of ${Object.keys(CHECKPOINTS).join(', ')}`);
  }
  if ((feature === PROJECT) !== (checkpoint === 'foundation')) {
    throw misuse('The foundation belongs to the project and every other checkpoint to a feature. '
      + `Use "project foundation", or a feature with one of ${Object.keys(CHECKPOINTS).slice(1).join(', ')}`);
  }
  const changeType = feature === PROJECT ? PROJECT : readFeature(root, feature).changeType;
  if (kind === 'exception') {
    if (checkpoint !== 'verified') throw misuse('An exception is always about the checkpoint verified');
    if (changeType !== 'emergency') {
      throw refusal(`Only an emergency can have an exception, and ${feature} has the type ${changeType}. `
        + `Ask for a waiver instead: ${uxCommand(`waive ${feature} verified --reason <reason> --until <date>`)}`);
    }
  }
  if (!CHECKPOINTS[checkpoint].appliesTo.includes(changeType)) {
    throw refusal(`${feature} has the type ${changeType}, which has no ${checkpoint} checkpoint: nothing to sign there`);
  }
  if (kind === 'approve' && checkpoint === 'verified') {
    throw refusal('The checkpoint verified is computed from evidence, so nobody approves it. '
      + `See which evidence is missing: ${uxCommand(`status ${feature}`)}`);
  }
}

/** Throws when the policy does not let this checkpoint be waived. */
function assertWaivable(root, { feature, checkpoint }) {
  const { config, errors } = loadConfig(root);
  if (errors.length) throw misuse(`Nothing can be waived while the policy cannot be read. Repair ${errors.join('; ')}`);
  // Every check of the checkpoint counts, also one that this type of change does not need today.
  const listed = [checkpoint, ...CHECKPOINTS[checkpoint].needs.map((need) => need.name)]
    .filter((name) => config.approvals.neverWaive.includes(name));
  if (listed.length) {
    throw refusal(`The checkpoint ${checkpoint} cannot be waived: `
      + `approvals.neverWaive in config.json lists ${listed.join(', ')}. `
      + `See what is missing: ${uxCommand(`status ${feature}`)}`);
  }
}

/** The end of a waiver as an ISO time. A date alone lasts until the end of that day in UTC. */
function parseUntil(until, now) {
  if (isBlank(until)) throw misuse('--until is missing: name the date on which this ends, such as 2027-01-31');
  const text = until.trim();
  const full = /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T23:59:59.999Z` : text;
  const day = new Date(`${full.slice(0, 10)}T00:00:00Z`);
  // Date.parse reads 31 February as 3 March.
  const exists = !Number.isNaN(day.getTime()) && day.toISOString().startsWith(full.slice(0, 10));
  if (!exists || validate(REQUEST.properties.until, full).length) {
    throw misuse(`--until ${text} is not a date. Use a date such as 2027-01-31, or a time such as 2027-01-31T12:00:00Z`);
  }
  if (Date.parse(full) <= now.getTime()) throw misuse(`--until ${text} must be in the future`);
  return new Date(full).toISOString();
}

/** The rejections of exactly this content that no person has overridden yet, as {file, data}. */
function openRejections(root, owner, checkpoint, covers) {
  const { records } = readRecords(recordDir(root, owner, 'decisions'), decisionSchema);
  const same = records.filter(({ data }) => data.feature === owner && data.checkpoint === checkpoint);
  const open = Object.entries(covers).flatMap(([id, covered]) => {
    const about = same.filter(({ data }) =>
      Object.hasOwn(data.covers, id) && canonicalJson(data.covers[id]) === canonicalJson(covered));
    const overridden = new Set(about
      .filter(({ data }) => data.decision === 'approve' && data.approver.type === 'human')
      .flatMap(({ data }) => data.supersedes ?? []));
    return about.filter(({ file, data }) => data.decision === 'reject' && !overridden.has(file));
  });
  return [...new Set(open)];
}

// ---- Requests

const requestFile = (root, code) => path.join(layout(root).requests, `${code}.json`);
/** An empty file that stays behind for every code that was used. */
const usedFile = (root, code) => path.join(layout(root).requests, `${code}.used`);

function saveRequest(root, request) {
  ensureLocal(root);
  fs.mkdirSync(layout(root).requests, { recursive: true });
  for (;;) {
    const code = randomChars(6);
    try {
      fs.writeFileSync(requestFile(root, code), `${JSON.stringify(request, null, 2)}\n`, { flag: 'wx' });
      return code;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

/** The request, or null when the code is unknown or used. Throws when the file is damaged. */
function readRequest(root, code) {
  if (fs.existsSync(usedFile(root, code))) return null;
  let text;
  try {
    text = fs.readFileSync(requestFile(root, code), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  let request;
  try {
    request = JSON.parse(text);
  } catch {
    // Reported below together with other damage.
  }
  if (validate(REQUEST, request).length) {
    throw misuse(`The request ${code} cannot be read. Make a new one: ${uxCommand('status')} shows the command`);
  }
  return request;
}

/**
 * Asks a person to decide about everything that the checkpoint covers now. Throws an error with
 * `exitCode` when that is not possible. `feature` is a slug or "project".
 */
function createRequest(root, { feature, checkpoint, kind, reason, until, now = new Date() }) {
  const start = new Date(now);
  assertRequestable(root, { feature, checkpoint, kind });
  const terms = {};
  if (kind !== 'approve') {
    if (isBlank(reason)) throw misuse(`--reason is missing: say why this ${NAMES[kind]} is needed`);
    Object.assign(terms, { reason: reason.trim(), until: parseUntil(until, start) });
  }
  const covers = coversFor(root, feature, checkpoint);
  if (kind === 'approve' && !Object.keys(covers).length) {
    throw refusal(`There is nothing to approve for ${checkpoint} yet. See what is missing: ${uxCommand(`status ${feature}`)}`);
  }
  const supersedes = openRejections(root, feature, checkpoint, covers).map(({ file }) => file);
  const expires = new Date(start.getTime() + LIFETIME_MS).toISOString();
  const code = saveRequest(root, { feature, checkpoint, kind, ...terms, covers, supersedes, expires });
  return { code, covers, expires };
}

/** The command that makes a request like this one again. */
function requestAgain({ feature, checkpoint, kind }) {
  const terms = '--reason <reason> --until <date>';
  if (kind === 'exception') return uxCommand(`exception ${feature} ${terms}`);
  return uxCommand(kind === 'waive' ? `waive ${feature} ${checkpoint} ${terms}` : `request ${feature} ${checkpoint}`);
}

/** Throws when a person can no longer decide on this request. */
function assertOpen(root, request, now) {
  const { feature, checkpoint, covers, expires } = request;
  const again = `Ask for a new code: ${requestAgain(request)}`;
  if (Date.parse(expires) <= now.getTime()) throw refusal(`This code expired on ${expires}. ${again}`);
  if (feature !== PROJECT) readFeature(root, feature);
  if (canonicalJson(coversFor(root, feature, checkpoint)) !== canonicalJson(covers)) {
    throw refusal(`The content of ${checkpoint} for ${feature} changed since this request. ${again}`);
  }
}

/** Throws when this request may not be confirmed, although it is open. */
function assertConfirmable(root, request, now) {
  const { feature, checkpoint, kind, covers, supersedes, until } = request;
  assertRequestable(root, request);
  if (kind === 'waive') assertWaivable(root, request);
  if (kind !== 'approve' && !(Date.parse(until) > now.getTime())) {
    throw refusal(`The end date of this ${NAMES[kind]} has passed. Ask for a new code: ${requestAgain(request)}`);
  }
  // The person has not seen a rejection that came after the request.
  const unseen = openRejections(root, feature, checkpoint, covers).filter(({ file }) => !supersedes.includes(file));
  if (unseen.length) {
    const reasons = unseen.map(({ data }) => data.reason).join('; ');
    throw refusal(`This content was rejected after the request was made (${reasons}). `
      + `Change it, or ask for a new code that overrides the rejection: ${requestAgain(request)}`);
  }
}

/** The requests that a person can still confirm, as {code, feature, checkpoint, kind, expires}. */
function pendingRequests(root, { now = new Date() } = {}) {
  let names = [];
  try {
    names = fs.readdirSync(layout(root).requests);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const codes = names.filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));
  return codes.filter((code) => CODE.test(code)).flatMap((code) => {
    try {
      const request = readRequest(root, code);
      assertOpen(root, request, new Date(now));
      assertConfirmable(root, request, new Date(now));
      const { feature, checkpoint, kind, expires } = request;
      return [{ code, feature, checkpoint, kind, expires }];
    } catch {
      return []; // Used in the meantime, expired, damaged or out of date.
    }
  });
}

// ---- Decisions

function userName() {
  try {
    return os.userInfo().username || 'unknown';
  } catch {
    return process.env.USER || process.env.USERNAME || 'unknown'; // An account without a name, as in some containers.
  }
}

function buildRecord(request, { code, action, reason, now }) {
  const { feature, checkpoint, kind, covers, supersedes, until } = request;
  const record = {
    schema: 'ux/decision@1',
    decision: action === 'reject' ? 'reject' : kind,
    feature,
    checkpoint,
    // Refusing a waiver or an exception says nothing about the content, so nothing counts as rejected.
    covers: action === 'reject' && kind !== 'approve' ? {} : covers,
    approver: { type: 'human', id: userName(), assurance: 'local-prompt' },
    at: now.toISOString(),
    request: code,
  };
  if (action === 'reject') return { ...record, reason: reason.trim() };
  if (supersedes.length) record.supersedes = supersedes;
  if (kind !== 'approve') return { ...record, reason: request.reason, expires: until };
  return isBlank(reason) ? record : { ...record, reason: reason.trim() };
}

/**
 * Uses up the code and writes the record. Returns its path, or null when another session was first.
 * Creating the .used file is the claim, because only one process can create a file. Renaming the
 * request is not enough: on Windows two processes can both rename it to the same name and both succeed.
 */
function claimAndWrite(root, code, record) {
  const used = usedFile(root, code);
  try {
    fs.writeFileSync(used, '', { flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') return null;
    throw error;
  }
  const dir = recordDir(root, record.feature, 'decisions');
  let name;
  try {
    name = writeRecord(dir, record);
  } catch (error) {
    fs.rmSync(used, { force: true }); // Nothing was recorded, so the code stays good.
    throw error;
  }
  try {
    fs.rmSync(requestFile(root, code), { force: true });
  } catch {
    // The .used file stays, so the request does nothing any more.
  }
  return toRel(root, path.join(dir, name));
}

function describeOutcome(root, request, record, now) {
  const { feature, checkpoint, kind, until } = request;
  const what = `${checkpoint} of ${feature}`;
  const refused = record.decision === 'reject';
  const confirmed = {
    approve: `Approved: ${what}.`,
    waive: `Waived until ${until}: ${what}. This is not an approval.`,
    exception: `Exception until ${until}: ${feature} may go on, and the missing checks are still owed.`,
  };
  const denied = kind === 'approve'
    ? `Rejected: ${what}. Reason: ${record.reason}.`
    : `The ${NAMES[kind]} was refused: ${what} still has to pass.`;
  const overrides = record.supersedes ? ` This overrides ${record.supersedes.length} earlier rejection(s).` : '';
  const derived = feature === PROJECT ? deriveProject(root, { now }) : deriveFeature(root, feature, { now });
  const { status, missing } = derived.checkpoints[checkpoint];
  const open = missing.length ? ` Still open: ${missing[0]}.` : '';
  return `${refused ? denied : confirmed[kind]}${overrides} The checkpoint is now ${status}.${open} `
    + `Details: ${uxCommand(`status ${feature}`)}`;
}

function decide(root, { code: typed, action, reason, sessionId, now }) {
  if (!['approve', 'reject'].includes(action)) throw misuse('The action must be approve or reject');
  const code = String(typed ?? '').trim().toLowerCase();
  const unknown = () =>
    refusal(`The code "${code.slice(0, 40)}" is already used or unknown. See what is open: ${uxCommand('status')}`);
  const request = CODE.test(code) ? readRequest(root, code) : null;
  if (!request) throw unknown();
  if (action === 'reject' && isBlank(reason)) {
    throw misuse(`A rejection needs a reason. Type: /ux-superpowers:reject ${code} <reason>`);
  }
  assertOpen(root, request, now);
  if (action === 'approve') assertConfirmable(root, request, now);

  const record = buildRecord(request, { code, action, reason, now });
  const file = claimAndWrite(root, code, record);
  if (!file) throw unknown();

  // The decision stands from here on, so nothing below may turn it into a failure.
  let message = `Recorded: ${record.decision}, ${request.checkpoint} of ${request.feature}.`;
  try {
    message = describeOutcome(root, request, record, now);
    const data = { decision: record.decision, checkpoint: record.checkpoint, request: code, session: sessionId };
    appendEvent(root, { type: 'approval.recorded', feature: record.feature, subject: file, actor: record.approver, data });
  } catch {
    // The status can be asked for again, and the event log is only a hint.
  }
  return { ok: true, message: `${message}\nRecord: ${file}`, file };
}

/**
 * Records what a person typed. Only the hook for typed commands may call this: it is the one place
 * that writes `approver.type: "human"`. Never throws; `file` is relative to the project root.
 */
function decideByHuman(root, { code, action, reason, sessionId, now = new Date() }) {
  try {
    return decide(root, { code, action, reason, sessionId, now: new Date(now) });
  } catch (error) {
    return { ok: false, message: `Nothing was recorded. ${error.message}` };
  }
}

module.exports = {
  NAMES, assertRequestable, assertWaivable, createRequest, decideByHuman, isBlank, misuse, openRejections, pendingRequests,
  randomChars, readFeature, recordDir, refusal,
};
