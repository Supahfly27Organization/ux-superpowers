'use strict';

const { ARCHITECTURE_FILE, PROJECT, UNKNOWN_TYPE } = require('./artifacts.cjs');
const { pathKey } = require('./paths.cjs');
const { explainStates } = require('./screen-states.cjs');

const DESIGNED = ['greenfield', 'feature', 'redesign'];
const REPAIRS = ['bugfix', 'refactor'];
const SETTLED = ['passed', 'waived', 'not-applicable'];

/** The type to judge by. An unreadable feature.json gets the strictest rules: those of a new product. */
const judgedType = (changeType) => (changeType === UNKNOWN_TYPE ? 'greenfield' : changeType);

/** True for the decision that lets an emergency go on without its checks at the time `now`. Only a person can make it. */
const isExceptionInForce = ({ decision, checkpoint, approver, expires }, now) =>
  decision === 'exception' && checkpoint === 'verified' && approver.type === 'human' && Date.parse(expires) > now;

/** True when a checkpoint keeps nothing from going on. */
const isSettled = ({ status }) => SETTLED.includes(status);

/** The checkpoints that people see, as [name, checkpoint]. Only a new product has one for its brief. */
const shownCheckpoints = ({ checkpoints }) =>
  Object.entries(checkpoints).filter(([name, { status }]) => name !== 'brief' || status !== 'not-applicable');

/** An audit reviews and changes nothing, so it does not speak for the files that it names. */
const isAudit = (changeType) => changeType === 'audit';

/**
 * The checkpoints in order, with the internal gates (G0 to G6, F0 to F6) that each part decides.
 * - `covers`: the type of each covered node. A document has the type written in feature.json.
 *   A type that several checkpoints cover belongs to the first one that applies to the type of work.
 * - `needs`: what must hold besides approvals. `module` limits a need to projects with that module.
 *   `repairs` limits it for bug fixes and refactors: "never", or "component" for changes that touch
 *   a component with an approval. Without it the need always applies.
 */
const CHECKPOINTS = {
  foundation: {
    appliesTo: ['project'],
    scope: 'project',
    covers: { TOK: ['F0'], CMP: ['F0'], PCMP: ['F0'], API: ['F0'], architecture: ['F0'], personality: ['F0'], system: ['F0'] },
    needs: [],
  },
  // The brief of a new product is signed on its own. Elsewhere it is part of the structure.
  brief: {
    appliesTo: ['greenfield'],
    scope: 'feature',
    covers: { brief: ['G1'], research: ['G1'] },
    needs: [{ check: 'document', kind: 'brief', gates: ['G1'] }],
  },
  structure: {
    appliesTo: DESIGNED,
    scope: 'feature',
    after: 'brief',
    covers: {
      REQ: ['G0'], US: ['G0'], requirements: ['G0'], brief: ['G1'], research: ['G1'], blueprint: ['G1'],
      FLOW: ['G2'], SCR: ['G2'], NAV: ['G2'], WIRE: ['G2'],
    },
    needs: [
      { check: 'requirement', gates: ['G0'] },
      { check: 'document', kind: 'brief', gates: ['G1'] },
      { check: 'document', kind: 'blueprint', gates: ['G1'] },
      { check: 'requirementsReached', by: ['SCR', 'FLOW'], gates: ['G1'] },
      { check: 'statesCovered', gates: ['G2'] },
    ],
  },
  design: {
    appliesTo: DESIGNED,
    scope: 'feature',
    after: 'structure',
    covers: { PROTO: ['G3'], prototype: ['G3'], CMP: ['G3'], TOK: ['G3'], COPY: ['G3'] },
    needs: [
      { check: 'prototype', gates: ['G3'] },
      { check: 'evidence', name: 'ux-critique', gates: ['G4'] },
      { check: 'evidence', name: 'accessibility-design', gates: ['G4'] },
      { check: 'noCriticalFinding', gates: ['G4'] },
    ],
  },
  handoff: {
    appliesTo: DESIGNED,
    scope: 'feature',
    after: 'design',
    covers: { AC: ['G5'], PCMP: ['G5', 'F1'], API: ['G5', 'F1'] },
    needs: [
      { check: 'requirementsReached', by: ['AC'], gates: ['G5'] },
      { check: 'screensHaveComponents', gates: ['G5'] },
      { check: 'component', module: 'frontend', gates: ['G5'] },
      { check: 'componentsHaveFiles', gates: ['G5'] },
      { check: 'architecture', module: 'frontend', gates: ['F0'] },
    ],
  },
  verified: {
    appliesTo: [...DESIGNED, ...REPAIRS, 'emergency'],
    scope: 'feature',
    after: 'handoff',
    covers: {},
    needs: [
      // F2 (implementation complete) has no record of its own: a passing build and test run shows it.
      { check: 'evidence', name: 'engineering-tests', gates: ['F2', 'F3', 'F6'] },
      { check: 'evidence', name: 'frontend-review', gates: ['F4', 'F6'], repairs: 'never' },
      { check: 'evidence', name: 'ux-verification', gates: ['F5', 'G6', 'F6'], repairs: 'component' },
      { check: 'noCriticalFinding', gates: ['F6'] },
    ],
  },
};
const ORDER = Object.keys(CHECKPOINTS);

/** The types of feature nodes that evidence of each check must cover. */
const EVIDENCE_COVERS = {
  'ux-critique': ['SCR', 'PROTO', 'prototype', 'CMP', 'TOK', 'COPY'],
  'accessibility-design': ['SCR', 'PROTO', 'prototype', 'CMP', 'TOK', 'COPY'],
  'engineering-tests': ['AC', 'PCMP'],
  'frontend-review': ['PCMP'],
  'ux-verification': ['SCR', 'PROTO', 'prototype', 'COPY', 'AC', 'PCMP'],
};

/** Checks of the built interface. Their evidence must name the files of the components it covers. */
const VERIFIED_CHECKS = CHECKPOINTS.verified.needs.flatMap(({ name }) => name ?? []);

/**
 * What can keep a checkpoint from passing. A need is {kind, id?, message, rule?}; `id` is the node, check,
 * finding, file or checkpoint it is about, and `rule` tells which rule of the table above it comes from.
 * A need about a covered node also has `waitsFor`: the IDs that an approval of this checkpoint does not
 * settle. The kinds:
 * - blocked: an earlier checkpoint has to pass first
 * - invalid: a file cannot be read
 * - duplicate: an ID is defined more than once
 * - check: evidence is missing, failed, out of date or incomplete
 * - finding: a critical finding is open
 * - requirement: any other rule of the table above
 * - removed: a node that a decision covered is gone
 * - signature: a node without a decision that an approval of this checkpoint settles
 * - draft: a node without a decision that also waits for something an approval does not settle
 * - changed, suspect, held, rejected: a node with that status
 */
const createNeed = (kind, id, message) => (id === undefined ? { kind, message } : { kind, id, message });

const typeOf = (node) => (node.kind === 'DOC' ? node.data.kind : node.kind);

/**
 * The one checkpoint whose approval covers the node in this type of work, or null. Work that signs no
 * design, such as an audit, may still have nodes: they belong where a feature has them.
 */
function checkpointOf(node, changeType) {
  const judged = judgedType(changeType);
  const type = node.scope === PROJECT ? PROJECT : DESIGNED.find((name) => name === judged) ?? 'feature';
  const covers = (name) => CHECKPOINTS[name].appliesTo.includes(type) && Object.hasOwn(CHECKPOINTS[name].covers, typeOf(node));
  return ORDER.find(covers) ?? null;
}

/** Why nothing can approve the node where it is, to follow its name, or null. */
function explainUncovered(node, changeType) {
  if (checkpointOf(node, changeType)) return null;
  const hint = typeOf(node) === 'architecture' ? `: the architecture belongs in project/${ARCHITECTURE_FILE}` : '';
  return `has the kind ${typeOf(node)}, which cannot be approved at this level${hint}`;
}

/** Every checkpoint that covers the node in some type of work. */
const signersOf = (node) => ORDER.filter((name) =>
  CHECKPOINTS[name].scope === node.scope && Object.hasOwn(CHECKPOINTS[name].covers, typeOf(node)));

/** The feature nodes that evidence of this check must cover. */
function nodesForCheck(check, nodes) {
  const types = EVIDENCE_COVERS[check] ?? [];
  return nodes.filter((node) => node.scope === 'feature' && types.includes(typeOf(node)));
}

/** Every node ID that can be reached from the start by following next(id). */
function reach(start, next) {
  const found = new Set([start]);
  for (const id of found) for (const other of next(id)) found.add(other);
  found.delete(start);
  return found;
}

/**
 * True when one of the good records is later than every bad one. Times are compared as times;
 * at the same moment, or with an impossible date, the bad record counts.
 */
const outlasts = (good, bad) =>
  good.some((g) => bad.every((b) => Date.parse(b.at) < Date.parse(g.at)));

const latest = (records) => records.reduce((a, b) => (Date.parse(b.at) < Date.parse(a.at) ? a : b));

/** What differs between an evidence record and the current content. */
function outdated(record, state) {
  const nodes = Object.entries(record.covers).filter(([id, own]) => state.nodes.get(id)?.own !== own);
  const files = Object.entries(record.sources).filter(([rel, hash]) => state.fileHash(rel) !== hash);
  return [...nodes, ...files].map(([name]) => name);
}

const namesNothing = (record) => !Object.keys(record.covers).length && !Object.keys(record.sources).length;

/** What evidence of this check must name for a designed feature and the record leaves out. */
function gapsIn(record, check, required) {
  const nodes = required.filter((node) => !Object.hasOwn(record.covers, node.id)).map((node) => node.id);
  if (!VERIFIED_CHECKS.includes(check)) return nodes;
  const sources = new Set(Object.keys(record.sources).map(pathKey));
  const files = required.filter((node) => node.kind === 'PCMP').flatMap((node) => node.data.files ?? []);
  // Without a component there is no file to ask for by name, but some link to the code there must be.
  if (!files.length && !sources.size) return [...nodes, 'any source file'];
  return [...nodes, ...new Set(files.filter((file) => !sources.has(pathKey(file))))];
}

/** Explains why a record cannot be closed yet. Otherwise empty. */
const futureNote = (record, state) =>
  (Date.parse(record.at) > state.now ? `. It is dated ${record.at}, in the future, so only a record after that date closes it` : '');

/** A failure counts until a later pass, also when the content it was about has changed since. */
function checkEvidence({ name }, state) {
  const lacks = (message) => ({ needs: [createNeed('check', name, message)] });
  const records = state.evidence.filter((record) => record.check === name);
  const failures = records.filter((record) => record.verdict !== 'pass');
  const passes = records.filter((record) => record.verdict === 'pass' && !namesNothing(record) && outlasts([record], failures));
  const required = nodesForCheck(name, [...state.nodes.values()]);
  const gaps = (record) => (DESIGNED.includes(state.changeType) ? gapsIn(record, name, required) : []);
  const current = passes.filter((record) => !outdated(record, state).length);

  if (current.some((record) => !gaps(record).length)) return { needs: [] };
  if (current.length) {
    const names = gaps(latest(current)).join(', ');
    return lacks(`The ${name} evidence does not cover ${names}: run it again for everything`);
  }
  if (passes.length) {
    const names = outdated(latest(passes), state).join(', ');
    const old = lacks(`The ${name} evidence is out of date, because this changed: ${names}. Run it again`);
    return { ...old, lapsed: true };
  }
  if (failures.length) {
    const last = latest(failures);
    return lacks(`The latest ${name} result is "${last.verdict}": solve the cause and run it again${futureNote(last, state)}`);
  }
  return lacks(`There is no ${name} evidence for the current content: run the check and record its result`);
}

const isOpenCritical = (finding) => finding.severity === 'critical' && finding.status !== 'fixed';

/** The findings with a record for which isOpen holds and no later one for which it does not. */
function selectOpen(findings, isOpen) {
  return [...Map.groupBy(findings, (record) => record.id).values()].flatMap((records) => {
    const open = records.filter(isOpen);
    const isClosed = outlasts(records.filter((record) => !isOpen(record)), open);
    return open.length && !isClosed ? [latest(open)] : [];
  });
}

/** A critical finding is closed only by a later record that says it is fixed or no longer critical. */
const openCriticalFindings = (findings) => selectOpen(findings, isOpenCritical);

/** The other findings that are open, the major ones first. They keep no checkpoint from passing. */
function openOtherFindings(findings) {
  const critical = new Set(openCriticalFindings(findings).map(({ id }) => id));
  const others = selectOpen(findings, ({ status }) => status === 'open').filter(({ id }) => !critical.has(id));
  return ['critical', 'major', 'minor'].flatMap((severity) => others.filter((finding) => finding.severity === severity));
}

/** The critical and major findings that somebody set aside. They are listed, so that nobody can hide one in this way. */
const leftFindings = (findings) =>
  ['critical', 'major'].flatMap((level) => selectOpen(findings, ({ severity, status }) => severity === level && status === 'wont-fix'));

/** The entry of `neverWaive` that forbids a waiver of the checkpoint: its name or that of a check it needs. */
function neverWaivedBy(checkpoint, neverWaive) {
  const names = [checkpoint, ...CHECKPOINTS[checkpoint].needs.map((need) => need.name)];
  return neverWaive.find((name) => names.includes(name)) ?? null;
}

/**
 * What is wrong with the states of the screens of a feature, as {node, message}. Both the checkpoint and
 * the rule of `ux lint` ask here. Work that signs no design owes no states: the screens of an audit only
 * say what a finding is about.
 */
function stateProblems(nodes, changeType) {
  if (!DESIGNED.includes(judgedType(changeType))) return [];
  return nodes.filter((node) => node.scope === 'feature' && node.kind === 'SCR').flatMap((node) => {
    const message = explainStates(node.data.states);
    return message ? [{ node, message }] : [];
  });
}

const ofType = (state, ...types) =>
  [...state.nodes.values()].filter((node) => node.scope === 'feature' && types.includes(typeOf(node)));

const requirement = (message, node) => createNeed('requirement', node?.id, message);
const requireOne = (found, message) => ({ needs: found.length ? [] : [requirement(message)] });

/** One need for each node, with the sentence that explain(node) gives. */
const requireFor = (nodes, explain) => ({ needs: nodes.map((node) => requirement(explain(node), node)) });

/** One function per `check` in the table. Each returns the needs that are not met. */
const CHECKS = {
  evidence: checkEvidence,

  noCriticalFinding: (rule, state) => ({
    needs: openCriticalFindings(state.findings).map((finding) => createNeed('finding', finding.id,
      `Critical finding ${finding.id} is open for ${finding.nodes.join(', ') || 'this feature'}: `
        + `${finding.recommendation}${futureNote(finding, state)}`)),
  }),

  requirement: (rule, state) =>
    requireOne(ofType(state, 'REQ'), 'There is no requirement: add at least one REQ node'),

  document: ({ kind }, state) =>
    requireOne(ofType(state, kind), `There is no ${kind}: write it and list it under documents in feature.json`),

  prototype: (rule, state) => {
    const empty = ofType(state, 'PROTO').filter((node) => !node.data.files?.length);
    if (empty.length) return requireFor(empty, (node) => `${node.id} in ${node.file} lists no files: add the prototype files`);
    return requireOne(ofType(state, 'PROTO', 'prototype'), 'There is no prototype: add a PROTO node with its files');
  },

  requirementsReached: ({ by }, state) => {
    const later = ofType(state, ...by).map((node) => node.id);
    const lost = ofType(state, 'REQ').filter((node) => {
      if (node.data.outOfScope === true) return false;
      const reached = reach(node.id, state.dependents);
      return !later.some((id) => reached.has(id));
    });
    return requireFor(lost, (node) =>
      `No ${by.join(' or ')} depends on ${node.id}: add one, or mark the requirement "outOfScope": true`);
  },

  statesCovered: (rule, state) => ({
    needs: stateProblems([...state.nodes.values()], state.changeType)
      .map(({ node, message }) => requirement(`${node.id} in ${node.file} ${message}`, node)),
  }),

  screensHaveComponents: (rule, state) => {
    const isComponent = (id) => state.nodes.get(id)?.kind === 'CMP';
    const bare = ofType(state, 'SCR').filter((node) =>
      ![...reach(node.id, state.dependencies), ...reach(node.id, state.dependents)].some(isComponent));
    return requireFor(bare, (node) => `${node.id} in ${node.file} has no component: connect a CMP node with it`);
  },

  component: (rule, state) =>
    requireOne(ofType(state, 'PCMP'), 'There is no component contract: add a PCMP node with its source files'),

  componentsHaveFiles: (rule, state) => {
    const empty = ofType(state, 'PCMP').filter((node) => !node.data.files?.length);
    return requireFor(empty, (node) => `${node.id} in ${node.file} lists no files: add the source files of the component`);
  },

  architecture: (rule, state) => {
    const documents = [...state.nodes.values()].filter((node) => node.scope === 'project' && typeOf(node) === 'architecture');
    if (!documents.length) {
      return requireOne([], `There is no project/${ARCHITECTURE_FILE}: write it and have it approved`);
    }
    const open = documents.filter((node) => state.results.get(node.id).status !== 'approved');
    return requireFor(open, (node) => `${node.file} is not approved: approve the project foundation`);
  },
};

/** The rules of a checkpoint that apply to this change and this project. */
function rulesOf(checkpoint, { changeType, modules, touchesComponent }) {
  const signedAt = (kind) => checkpointOf({ kind: 'DOC', scope: 'feature', data: { kind } }, changeType);
  return CHECKPOINTS[checkpoint].needs.filter((rule) => {
    // The brief is missing only where it is signed.
    if (rule.check === 'document' && signedAt(rule.kind) !== checkpoint) return false;
    if (rule.module && !modules.includes(rule.module)) return false;
    if (!rule.repairs || !REPAIRS.includes(changeType)) return true;
    return rule.repairs === 'component' && touchesComponent;
  });
}

/** The fields that tell a rule of the table from the others. */
const RULE_FIELDS = ['check', 'kind', 'by', 'name'];

/** The needs of a rule that are not met. Each says in `rule` which one it comes from, which tells what can settle it. */
function checkRule(rule, state) {
  const result = CHECKS[rule.check](rule, state);
  const origin = Object.fromEntries(Object.entries(rule).filter(([field]) => RULE_FIELDS.includes(field)));
  return { ...result, needs: result.needs.map((need) => ({ ...need, rule: origin })) };
}

module.exports = {
  CHECKPOINTS, DESIGNED, EVIDENCE_COVERS, REPAIRS, VERIFIED_CHECKS,
  checkRule, checkpointOf, createNeed, explainUncovered, isAudit, isExceptionInForce, isOpenCritical, isSettled, judgedType,
  neverWaivedBy, nodesForCheck, latest, leftFindings, openCriticalFindings, openOtherFindings, rulesOf, shownCheckpoints, signersOf,
  stateProblems, typeOf,
};
