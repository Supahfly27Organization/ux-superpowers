'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PROJECT, loadFeature, loadProject } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { coversFor, deriveFeature, deriveProject, withoutRules } = require('./derive.cjs');
const { appendEvent, ensureLocal } = require('./events.cjs');
const { CHECKPOINTS, isOpenCritical, neverWaivedBy, openCriticalFindings } = require('./gates.cjs');
const { canonicalJson } = require('./hash.cjs');
const nodeStatus = require('./node-status.cjs');
const { cannotRead, isMissing, layout, toRel, uxCommand } = require('./paths.cjs');
const { pause } = require('./records.cjs');
const { validate } = require('./schema.cjs');
const {
  assertValidRecord, isBlank, isWaiverNote, misuse, randomChars, readFeature, readFolder, recordDir, refusal, saveRecord,
} = require('./support.cjs');
const { cleanText } = require('./text.cjs');
const decisionSchema = require('../../schemas/decision.schema.json');

const CODE = /^[a-z2-7]{6}$/;
const LIFETIME_MS = 72 * 3_600_000;
// How long to wait for the record of a session that is using the same code.
const RECORD_WAIT = { all: 5000, step: 50 };
const KINDS = ['approve', 'waive', 'exception'];
/** How each kind of request is called in messages. */
const NAMES = { approve: 'approval', waive: 'waiver', exception: 'exception' };
const REQUEST = {
  type: 'object',
  required: ['feature', 'checkpoint', 'kind', 'covers', 'supersedes', 'shown', 'expires'],
  properties: {
    feature: decisionSchema.properties.feature,
    checkpoint: decisionSchema.properties.checkpoint,
    kind: { enum: KINDS },
    covers: decisionSchema.properties.covers,
    supersedes: decisionSchema.properties.supersedes,
    shown: {
      type: 'object',
      required: ['needs', 'findings', 'exempt'],
      properties: { needs: { type: 'array' }, findings: { type: 'array' }, exempt: { type: 'array' } },
    },
    expires: decisionSchema.properties.expires,
    reason: decisionSchema.properties.reason,
    changeType: decisionSchema.properties.changeType,
    until: decisionSchema.properties.expires,
  },
};

// ---- Rules

const typeOfWork = (root, owner) => (owner === PROJECT ? PROJECT : readFeature(root, owner).changeType);

/** Throws unless a person can decide this kind of thing about this checkpoint. */
function assertRequestable(root, { feature, checkpoint, kind }) {
  if (!KINDS.includes(kind)) throw misuse(`The kind of a request must be one of ${KINDS.join(', ')}`);
  if (!Object.hasOwn(CHECKPOINTS, checkpoint)) {
    throw misuse(`There is no checkpoint "${cleanText(checkpoint)}". Use one of ${Object.keys(CHECKPOINTS).join(', ')}`);
  }
  if ((feature === PROJECT) !== (checkpoint === 'foundation')) {
    throw misuse('The foundation belongs to the project and every other checkpoint to a feature. '
      + `Use "project foundation", or a feature with one of ${Object.keys(CHECKPOINTS).slice(1).join(', ')}`);
  }
  const changeType = typeOfWork(root, feature);
  if (kind === 'exception') {
    if (checkpoint !== 'verified') throw misuse('An exception is always about the checkpoint verified');
    if (changeType !== 'emergency') {
      throw refusal(`Only an emergency can have an exception, and ${feature} has the type ${changeType}. `
        + `Ask for a waiver instead: ${uxCommand(`waive ${feature} verified --reason <reason> --until <date>`)}`);
    }
  }
  if (!CHECKPOINTS[checkpoint].appliesTo.includes(changeType)) {
    if (checkpoint === 'brief' && CHECKPOINTS.structure.appliesTo.includes(changeType)) {
      throw refusal(`Only a new product has a signature for its brief alone. ${feature} has the type ${changeType}, so its brief `
        + `is signed with structure: ${requestAgain({ feature, checkpoint: 'structure', kind })}`);
    }
    throw refusal(`${feature} has the type ${changeType}, which has no ${checkpoint} checkpoint: nothing to sign there`);
  }
  if (kind === 'approve' && checkpoint === 'verified') {
    throw refusal('The checkpoint verified is computed from evidence, so nobody approves it. '
      + `See which evidence is missing: ${uxCommand(`status ${feature}`)}`);
  }
}

const statusOf = (root, owner, now) => (owner === PROJECT ? deriveProject(root, { now }) : deriveFeature(root, owner, { now }));

/** The policy in config.json. Throws when it cannot be read, because nothing may be let through then. */
function readPolicy(root) {
  const { config, errors } = loadConfig(root);
  if (!errors.length) return config.approvals;
  const problems = errors.map((error) => cleanText(error)).join('; ');
  throw misuse(`Nothing can be waived or excepted while the policy cannot be read. Repair ${problems}`);
}

/** Throws when the policy does not let this checkpoint be waived. */
function assertWaivable(root, { feature, checkpoint }) {
  const entry = neverWaivedBy(checkpoint, readPolicy(root).neverWaive);
  if (!entry) return;
  throw refusal(`The checkpoint ${checkpoint} cannot be waived: `
    + `approvals.neverWaive in config.json lists ${cleanText(entry)}. See what is missing: ${uxCommand(`status ${feature}`)}`);
}

/** Throws when the files are in a state in which no waiver of this checkpoint counts, so nobody is asked for one. */
function assertWaiverCounts(root, { feature, checkpoint }, now) {
  const { checkpoints, invalid } = statusOf(root, feature, now);
  const folders = ['decisions', 'evidence', 'findings'].map((name) => `${toRel(root, recordDir(root, feature, name))}/`);
  const damaged = invalid.map(({ file }) => file).filter((file) => folders.some((folder) => file.startsWith(folder)));
  if (damaged.length) {
    throw misuse(`No waiver of ${checkpoint} counts while records of ${feature} cannot be used, because they may have ended `
      + `or rejected it. Repair ${[...new Set(damaged)].map((file) => cleanText(file)).join(', ')}`);
  }
  // Every waiver decided before that time would be older than the finding, which ends it.
  const isAhead = ({ data }) => isOpenCritical(data) && !(Date.parse(data.at) < now.getTime());
  const ahead = readFolder(root, feature, 'findings').find(isAhead);
  if (ahead) {
    throw refusal(`No waiver of ${checkpoint} counts yet: the critical finding ${cleanText(ahead.data.id)} is dated `
      + `${ahead.data.at}, in the future, so it would end the waiver at once. The clock of the computer that recorded it may be wrong. `
      + 'Ask again after that time');
  }
  const repeated = checkpoints[checkpoint].needs.find(({ kind }) => kind === 'duplicate');
  if (repeated) throw refusal(`No waiver of ${checkpoint} counts yet. ${cleanText(repeated.message, 600)}`);
}

/** Throws when a decision would be about nothing. */
function assertCovers({ feature, checkpoint, kind }, covers) {
  if (Object.keys(covers).length) return;
  if (kind === 'approve') {
    throw refusal(`There is nothing to approve for ${checkpoint} yet. See what is missing: ${uxCommand(`status ${feature}`)}`);
  }
  // Elsewhere a waiver of nothing ends as soon as a node is added. Code can change without adding one.
  if (kind === 'waive' && checkpoint === 'verified') {
    const evidence = `evidence ${feature} <check> --verdict <verdict> --source <glob> --by <role>:<agent-id>`;
    throw refusal(`${feature} has no handoff nodes that a waiver of verified could be bound to, so it would not count. `
      + `Run the checks and record them: ${uxCommand(evidence)}. `
      + `For an emergency, ask for an exception: ${uxCommand(`exception ${feature} --reason <reason> --until <date>`)}`);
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
    throw misuse(`--until ${cleanText(text)} is not a date. Use a date such as 2027-01-31, or a time such as 2027-01-31T12:00:00Z`);
  }
  if (Date.parse(full) <= now.getTime()) throw misuse(`--until ${text} must be in the future`);
  return new Date(full).toISOString();
}

/** The rejections that hold for exactly this content, as {file, data}. */
function openRejections(root, owner, checkpoint, covers) {
  const { changeType, nodes } = owner === PROJECT ? loadProject(root) : loadFeature(root, owner);
  const decisions = readFolder(root, owner, 'decisions').filter(({ data }) => data.feature === owner);
  return nodeStatus.openRejections(checkpoint, covers, { nodes, changeType, decisions });
}

/**
 * What a person is shown before deciding and what the code is bound to. A request stores it, and its
 * code works only while all of it is still the same. Reviews and findings that are not critical are shown
 * as well, but not here: one recorded in the meantime must not void a code that the person has. `exempt` names what an exception lets through although the policy
 * never waives it. Why an older waiver does not count is left out: it changes with the time alone.
 */
function lookAt(root, { feature, checkpoint, kind }, now) {
  const found = statusOf(root, feature, now).checkpoints[checkpoint].needs;
  const needs = withoutRules(found.filter((need) => !isWaiverNote(need, checkpoint)));
  const covers = coversFor(root, feature, checkpoint);
  const isLetThrough = (name) => name === checkpoint || needs.some(({ kind: need, id }) => need === 'check' && id === name);
  return {
    covers,
    supersedes: openRejections(root, feature, checkpoint, covers).map(({ file }) => file),
    shown: {
      needs,
      findings: openCriticalFindings(readFolder(root, feature, 'findings').map(({ data }) => data)),
      exempt: kind === 'exception' ? readPolicy(root).neverWaive.filter(isLetThrough) : [],
    },
  };
}

// ---- Requests

const requestFile = (root, code) => path.join(layout(root).requests, `${code}.json`);
/** An empty file that stays behind for every code that was used. */
const usedFile = (root, code) => path.join(layout(root).requests, `${code}.used`);
const isUsed = (root, code) => fs.existsSync(usedFile(root, code));

function saveRequest(root, request) {
  ensureLocal(root);
  fs.mkdirSync(layout(root).requests, { recursive: true });
  for (;;) {
    const code = randomChars(6);
    if (isUsed(root, code)) continue;
    try {
      fs.writeFileSync(requestFile(root, code), `${JSON.stringify(request, null, 2)}\n`, { flag: 'wx' });
      return code;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

/** The request, or null when there is no file for this code. Throws when the file is damaged. */
function readRequest(root, code) {
  let text;
  try {
    text = fs.readFileSync(requestFile(root, code), 'utf8');
  } catch (error) {
    // Windows answers with a permission error while another session deletes the request that it used.
    if (isMissing(error) || isUsed(root, code)) return null;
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
  if (kind === 'waive') terms.changeType = typeOfWork(root, feature);
  const asked = lookAt(root, { feature, checkpoint, kind }, start);
  assertCovers({ feature, checkpoint, kind }, asked.covers);
  if (kind === 'waive') assertWaiverCounts(root, { feature, checkpoint }, start);
  const expires = new Date(start.getTime() + LIFETIME_MS).toISOString();
  const code = saveRequest(root, { feature, checkpoint, kind, ...terms, ...asked, expires });
  return { code, covers: asked.covers, expires };
}

/** The command that makes a request like this one again. */
function requestAgain({ feature, checkpoint, kind }) {
  const terms = '--reason <reason> --until <date>';
  if (kind === 'exception') return uxCommand(`exception ${feature} ${terms}`);
  return uxCommand(kind === 'waive' ? `waive ${feature} ${checkpoint} ${terms}` : `request ${feature} ${checkpoint}`);
}

/** Up to three of the texts, cleaned, and how many more there are. */
function listTexts(texts) {
  const more = texts.length > 3 ? `; and ${texts.length - 3} more` : '';
  return texts.slice(0, 3).map((text) => cleanText(text)).join('; ') + more;
}

/** What is different from what the person was shown. Empty when nothing is. */
function describeChanges(request, current) {
  if (canonicalJson(current.covers) !== canonicalJson(request.covers)) return 'The content it covers is different.';
  const parts = ({ supersedes, shown }) => canonicalJson([supersedes, shown]);
  if (parts(current) === parts(request)) return '';

  const textsOf = ({ needs, findings, exempt }) => [
    ...findings.map(({ id, evidence }) => `critical finding ${id}: ${evidence}`),
    // The finding itself says more than the need about it.
    ...needs.filter(({ kind }) => kind !== 'finding').map(({ message }) => message),
    ...exempt.map((name) => `${name} is never waived`),
  ];
  const [before, after] = [textsOf(request.shown), textsOf(current.shown)];
  const added = after.filter((text) => !before.includes(text));
  const gone = before.filter((text) => !after.includes(text));
  return [
    ...(added.length ? [`New: ${listTexts(added)}.`] : []),
    ...(gone.length ? [`No longer the case: ${listTexts(gone)}.`] : []),
  ].join(' ') || 'Some detail of a finding, a need or a rejection is different.';
}

/** Throws when a person can no longer decide on this request. */
function assertOpen(root, request, now) {
  const { feature, checkpoint, kind, changeType, expires } = request;
  const again = `Ask for a new code: ${requestAgain(request)}`;
  if (Date.parse(expires) <= now.getTime()) throw refusal(`This code expired on ${expires}. ${again}`);
  const type = typeOfWork(root, feature);
  if (kind === 'waive' && changeType !== type) {
    throw refusal(`The type of ${feature} changed from ${changeType} to ${type} since this request. ${again}`);
  }
  const changes = describeChanges(request, lookAt(root, request, now));
  if (changes) {
    throw refusal(`What the person was shown about ${checkpoint} of ${feature} changed since this request. ${changes} ${again}`);
  }
}

/** Throws when the rules do not let this request be confirmed. */
function assertConfirmable(root, request, now) {
  const { kind, covers, until } = request;
  assertRequestable(root, request);
  assertCovers(request, covers);
  if (kind === 'waive') {
    assertWaivable(root, request);
    assertWaiverCounts(root, request, now);
  }
  if (kind !== 'approve' && !(Date.parse(until) > now.getTime())) {
    throw refusal(`The end date of this ${NAMES[kind]} has passed. Ask for a new code: ${requestAgain(request)}`);
  }
}

const normalizeCode = (typed) => String(typed ?? '').trim().toLowerCase();

const unknownCode = (code) =>
  refusal(`The code "${cleanText(code, 40)}" is already used or unknown. See what is open: ${uxCommand('status')}`);

/**
 * The error for a code that was used. The request stays until the record is written, so a request
 * that is left without a record means that the session which used the code stopped in between.
 */
function explainUsed(root, code) {
  let request;
  for (const end = Date.now() + RECORD_WAIT.all; Date.now() < end;) {
    request = readRequest(root, code);
    if (!request || !isUsed(root, code)) return unknownCode(code);
    if (readFolder(root, request.feature, 'decisions').some(({ data }) => data.request === code)) return unknownCode(code);
    pause(RECORD_WAIT.step); // Another session may be writing it right now.
  }
  return refusal(`Another session used the code ${code}, and no decision of it has been found. It may have stopped before it wrote `
    + `one, or still be writing. Look at ${uxCommand(`status ${request.feature}`)} before you ask again: ${requestAgain(request)}`);
}

/**
 * Runs checks that throw when the request can no longer be decided. A decision that another session
 * records in the meantime looks like a change of the content, so a code that is used by now is called that.
 */
function checkUnused(root, code, checks) {
  try {
    checks();
  } catch (error) {
    throw isUsed(root, code) || !fs.existsSync(requestFile(root, code)) ? explainUsed(root, code) : error;
  }
}

/** The request of a code that a person can still confirm. Throws an error that says why there is none. */
function openRequest(root, typed, now = new Date()) {
  const code = normalizeCode(typed);
  const request = CODE.test(code) ? readRequest(root, code) : null;
  if (!request) throw unknownCode(code);
  if (isUsed(root, code)) throw explainUsed(root, code);
  checkUnused(root, code, () => {
    assertConfirmable(root, request, now);
    assertOpen(root, request, now);
  });
  return { code, ...request };
}

/** The requests that a person can still confirm, as {code, feature, checkpoint, kind, expires}. */
function pendingRequests(root, { now = new Date() } = {}) {
  let names = [];
  try {
    names = fs.readdirSync(layout(root).requests);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
  const codes = names.filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));
  return codes.filter((code) => CODE.test(code) && !isUsed(root, code)).flatMap((code) => {
    try {
      const { feature, checkpoint, kind, expires } = openRequest(root, code, new Date(now));
      return [{ code, feature, checkpoint, kind, expires }];
    } catch {
      return []; // Used in the meantime, expired, damaged or out of date.
    }
  });
}

/** The pending requests, and as `problem` what is wrong with their folder, for those who can go on without them. */
function readPending(root, options) {
  try {
    return { pending: pendingRequests(root, options), problem: null };
  } catch (error) {
    return { pending: [], problem: { file: toRel(root, layout(root).requests), message: cannotRead(error) } };
  }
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
  const { feature, checkpoint, kind, covers, supersedes, until, changeType } = request;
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
  if (kind === 'waive') record.changeType = changeType;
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
  let saved;
  try {
    saved = saveRecord(root, record.feature, 'decisions', record);
  } catch (error) {
    fs.rmSync(used, { force: true }); // Nothing was recorded, so the code stays good.
    throw error;
  }
  try {
    fs.rmSync(requestFile(root, code), { force: true });
  } catch {
    // The .used file stays, so the request does nothing any more.
  }
  return saved;
}

function describeOutcome(root, request, record, now) {
  const { feature, checkpoint, kind, until } = request;
  const what = `${checkpoint} of ${feature}`;
  const refused = record.decision === 'reject';
  const confirmed = {
    approve: `Approved: ${what}.`,
    waive: `Waived until ${until}: ${what}. This is not an approval, and it ends earlier when something it covers `
      + 'or the type of work changes.',
    exception: `Exception until ${until}: ${feature} may go on, whatever changes. The missing checks are still owed.`,
  };
  const denied = kind === 'approve'
    ? `Rejected: ${what}. Reason: ${cleanText(record.reason).replace(/([^.!?])$/, '$1.')}`
    : `The ${NAMES[kind]} was refused: ${what} still has to pass.`;
  const overrides = record.supersedes ? ` This overrides ${record.supersedes.length} earlier rejection(s).` : '';
  const { status, missing } = statusOf(root, feature, now).checkpoints[checkpoint];
  const open = missing.length ? ` Still open: ${cleanText(missing[0], 600)}.` : '';
  return `${refused ? denied : confirmed[kind]}${overrides} The checkpoint is now ${status}.${open} `
    + `Details: ${uxCommand(`status ${feature}`)}`;
}

function decide(root, { code: typed, action, reason, sessionId, now }) {
  if (!['approve', 'reject'].includes(action)) throw misuse('The action must be approve or reject');
  const code = normalizeCode(typed);
  const request = CODE.test(code) ? readRequest(root, code) : null;
  if (!request) throw unknownCode(code);
  if (isUsed(root, code)) throw explainUsed(root, code);
  if (action === 'reject' && isBlank(reason)) {
    throw misuse(`A rejection needs a reason. Type: /ux-superpowers:reject ${code} <reason>`);
  }
  checkUnused(root, code, () => {
    if (action === 'approve') assertConfirmable(root, request, now);
    assertOpen(root, request, now);
  });

  const record = buildRecord(request, { code, action, reason, now });
  assertValidRecord('decisions', record); // Before the code is used up.
  const file = claimAndWrite(root, code, record);
  if (!file) throw explainUsed(root, code);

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
function decideByHuman(root, options) {
  try {
    const { code, action, reason, sessionId, now } = options ?? {};
    return decide(root, { code, action, reason, sessionId, now: new Date(now ?? Date.now()) });
  } catch (error) {
    return { ok: false, message: `Nothing was recorded. ${cleanText(error.message, 2000)}` };
  }
}

module.exports = {
  NAMES, assertRequestable, assertWaivable, createRequest, decideByHuman, misuse, openRejections, openRequest,
  pendingRequests, readPending, refusal,
};
