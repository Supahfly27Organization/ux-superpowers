'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  PROJECT, featureDir, featureSlugs, hashProjectFile, limitErrors, loadFeature, loadProject,
} = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const {
  CHECKPOINTS, DESIGNED, REPAIRS, checkRule, checkpointOf, createNeed, explainUncovered, isExceptionInForce, isSettled,
  judgedType, rulesOf, signersOf, typeOf,
} = require('./gates.cjs');
const { canonicalJson, sha256 } = require('./hash.cjs');
const { coversOf, duplicatesIn, findCycles, isSigned, judgeNodes } = require('./node-status.cjs');
const { layout, matchGlob, pathKey, toRel } = require('./paths.cjs');
const { readRecords } = require('./records.cjs');
const decisionSchema = require('../../schemas/decision.schema.json');
const evidenceSchema = require('../../schemas/evidence.schema.json');
const findingSchema = require('../../schemas/finding.schema.json');

// ---- Reading

/** The records of one kind. A record that cannot be trusted is invalid, because it may have been a rejection. */
function readOwn(root, owner, folder, schema, invalid) {
  const base = owner === PROJECT ? layout(root).project : featureDir(root, owner);
  if (!base) return [];
  const dir = path.join(base, folder);
  const { records, problems } = readRecords(dir, schema);
  const errors = Map.groupBy(problems, (problem) => problem.split(': ', 1)[0]);
  for (const [name, list] of errors) {
    const file = toRel(root, name === folder ? dir : path.join(dir, name));
    const messages = list.map((problem) => problem.slice(name.length + 2));
    for (const message of limitErrors(messages)) invalid.push({ file, message });
  }
  return records.filter(({ file, data }) => {
    const level = !data.checkpoint || (data.checkpoint === 'foundation') === (owner === PROJECT);
    if (data.feature === owner && level) return true;
    const about = [data.feature, data.checkpoint].filter(Boolean).join(' ');
    invalid.push({ file: toRel(root, path.join(dir, file)), message: `is about "${about}" and does not belong in this folder` });
    return false;
  });
}

/**
 * Rejections count from anyone. Everything that lets work continue needs a person, except approvals
 * of a checkpoint that the policy opens to agents. The foundation is not in the policy.
 */
function isAllowed({ decision, checkpoint, approver }, approvals) {
  if (decision === 'reject') return true;
  const agentsMay = decision === 'approve' && approvals[checkpoint] === 'agent';
  return approver.type === 'human' || (agentsMay && approver.type === 'agent');
}

const load = (root, owner, scope) => (scope === 'project' ? loadProject(root) : loadFeature(root, owner));

function loadState(root, owner, scope, now) {
  const { feature, changeType, nodes, invalid, duplicates } = load(root, owner, scope);
  const { config, errors } = loadConfig(root);
  const configErrors = fs.existsSync(layout(root).config) ? limitErrors(errors) : ['config.json: does not exist'];
  // The defaults may be looser than the policy that cannot be read, so then only people can approve.
  const isPolicyKnown = !configErrors.length;
  const approvals = isPolicyKnown ? config.approvals : {};

  // What is wrong with the records of the project and with the decisions of the feature.
  const projectDamage = [];
  const decisionDamage = [];
  const decisions = [...new Set([PROJECT, owner])]
    .flatMap((name) =>
      readOwn(root, name, 'decisions', decisionSchema, name === PROJECT ? projectDamage : decisionDamage))
    .filter(({ data }) => isAllowed(data, approvals));
  const recordProblems = [];
  const read = (folder, schema) => readOwn(root, owner, folder, schema, recordProblems).map(({ data }) => data);
  const evidence = read('evidence', evidenceSchema);
  const findings = read('findings', findingSchema);
  const projectFindings = scope === 'project' ? findings
    : readOwn(root, PROJECT, 'findings', findingSchema, projectDamage).map(({ data }) => data);

  const dependents = new Map([...nodes.keys()].map((id) => [id, []]));
  for (const node of nodes.values()) {
    for (const id of new Set(node.deps)) dependents.get(id)?.push(node.id);
  }
  const hashes = new Map();
  return {
    now: now.getTime(),
    changeType,
    sources: feature?.sources ?? [],
    modules: config.modules,
    nodes,
    duplicates,
    decisions,
    evidence,
    findings,
    projectFindings,
    isPolicyKnown,
    neverWaive: config.approvals.neverWaive,
    invalid: [...invalid, ...projectDamage, ...decisionDamage, ...recordProblems],
    recordProblems,
    // Those that may have ended or rejected a waiver of the checkpoint.
    damagedRecords: (checkpoint) => [
      ...(checkpoint === 'foundation' ? projectDamage : decisionDamage),
      ...(checkpoint === 'foundation' && scope !== 'project' ? [] : recordProblems),
    ],
    configErrors,
    dependents: (id) => dependents.get(id) ?? [],
    dependencies: (id) => nodes.get(id)?.deps ?? [],
    fileHash: (rel) => {
      if (!hashes.has(rel)) hashes.set(rel, hashProjectFile(root, rel));
      return hashes.get(rel);
    },
  };
}

// ---- Checkpoints

/**
 * Nodes that a decision covered and that the checkpoint does not cover any more: they are gone, or their
 * kind or the type of work changed. A removal is settled by an approval of all that is left which does not
 * name the node. No clock is involved, so merged branches cannot hide a removal from each other.
 */
function removedNodes(checkpoint, state) {
  if (!Object.keys(CHECKPOINTS[checkpoint].covers).length) return [];
  const signed = state.decisions.filter(({ data }) => data.checkpoint === checkpoint && isSigned({ data }));
  const isHere = (node) => checkpointOf(node, state.changeType) === checkpoint;
  const left = [...state.nodes.values()].filter(isHere);
  const complete = signed.filter(({ data }) =>
    data.decision === 'approve' && left.length && left.every((node) => data.covers[node.id]?.own === node.own));
  const isGone = ([id, { own }]) => {
    const node = state.nodes.get(id);
    if (state.duplicates.has(id)) return false; // Reported as a duplicate.
    if (!node) return true;
    // A record may also name a node that this checkpoint never covers. That means nothing while it is unchanged.
    // The kind of a document is not in its hash, so there a record of this checkpoint always means that it left.
    return !isHere(node) && (node.own !== own || node.kind === 'DOC' || signersOf(node).includes(checkpoint));
  };
  const gone = new Set(signed.flatMap(({ data }) => Object.entries(data.covers).filter(isGone).map(([id]) => id)));
  return [...gone].filter((id) => complete.every(({ data }) => Object.hasOwn(data.covers, id))).sort();
}

/** What became of a node that left a checkpoint: `node` when it still exists, and the checkpoint that signs it now, if any. */
function newPlace(id, { nodes, changeType }) {
  const node = nodes.get(id);
  return { node, signer: node ? checkpointOf(node, changeType) : null };
}

/** What a person must do about a node that the checkpoint does not cover any more. */
function explainRemoval(id, checkpoint, state) {
  const { node, signer } = newPlace(id, state);
  const again = `request approval for ${checkpoint} again`;
  if (!node) return `${id} was removed after a decision for ${checkpoint}: restore it, or ${again}`;
  if (!signer) {
    const file = node.kind === 'DOC' ? 'feature.json' : node.file;
    return `${id} was part of ${checkpoint} and has the kind ${typeOf(node)} now, which nothing can approve at this level: `
      + `correct its kind in ${file}, or ${again}`;
  }
  return `${id} was part of ${checkpoint} and is signed at ${signer} now: ${again}`;
}

/** What a person must do about a covered node that is not approved. */
function explain(node, checkpoint, state) {
  const { status, changed, rejections } = state.results.get(node.id);
  const name = `${node.id} in ${node.file}`;
  if (status === 'draft') return `${name} has no approval yet: request approval for ${checkpoint}`;
  if (status === 'changed') return `${name} changed since the last decision: request approval for ${checkpoint} again`;
  if (status === 'suspect') {
    return `${name} depends on ${changed.join(', ')}, which changed or no longer exists: `
      + `check that it still fits, then request approval for ${checkpoint}`;
  }
  if (status === 'rejected') {
    return `${name} was rejected (${rejections.at(-1).data.reason}): change it and request approval again, `
      + 'or have a person approve it as it is, which overrides the rejection';
  }
  if (state.looped.has(node.id)) return `${name} is in a dependency cycle or depends on one: break the cycle`;
  return `${name} waits for ${state.holdersOf(node.id).join(', ')}: settle that first`;
}

/** The need of a covered node that is not approved, with what an approval of the checkpoint does not settle. */
function needFor(node, checkpoint, state) {
  const { status } = state.results.get(node.id);
  const waitsFor = state.waitsFor(node.id);
  const kind = status === 'draft' && !waitsFor.length ? 'signature' : status;
  return { ...createNeed(kind, node.id, explain(node, checkpoint, state)), waitsFor };
}

const NOT_APPLICABLE = { status: 'not-applicable', gates: {}, missing: [], needs: [] };

/** The status of one checkpoint. `done` holds the statuses of the earlier ones. */
function judgeCheckpoint(checkpoint, state, done) {
  const rule = CHECKPOINTS[checkpoint];
  const type = judgedType(state.changeType);
  if (!rule.appliesTo.includes(type)) return structuredClone(NOT_APPLICABLE);

  const gates = {};
  const mark = (names, isMet) => { for (const name of names) gates[name] = (gates[name] ?? true) && isMet; };

  const before = done[rule.after];
  const isBlocked = before !== undefined && !isSettled(before);

  // An unreadable record matters to every change, an unreadable artifact only to designed work.
  const isDesigned = type === PROJECT || DESIGNED.includes(type);
  const invalid = isDesigned ? state.invalid : state.recordProblems;
  const checked = rulesOf(checkpoint, state).map((item) => ({ gates: item.gates, ...checkRule(item, state) }));
  for (const item of checked) mark(item.gates, !item.needs.length);

  const covered = [...state.nodes.values()].filter((node) => checkpointOf(node, state.changeType) === checkpoint);
  if (checkpoint === 'foundation' && !covered.length && !invalid.length) return structuredClone(NOT_APPLICABLE);
  const isEmpty = !covered.length && Object.keys(rule.covers).length > 0;
  const openIn = ({ results }) => covered.filter((node) => results.get(node.id).status !== 'approved');
  const open = openIn(state);
  for (const node of covered) mark(rule.covers[typeOf(node)], !open.includes(node));

  const unmet = [
    ...invalid.map(({ file, message }) => createNeed('invalid', file, `Repair ${file}: ${message}`)),
    ...duplicatesIn(checkpoint, state).map(([id, nodes]) => createNeed('duplicate', id,
      `${id} is defined more than once, in ${nodes.map((node) => node.file).join(' and ')}: keep one definition`)),
    ...checked.flatMap((item) => item.needs),
    ...(isEmpty ? [createNeed('requirement', undefined, `There is nothing to approve for ${checkpoint} yet`)] : []),
  ];
  const removed = removedNodes(checkpoint, state);
  const { isWaived, note } = state.waivers[checkpoint];
  const needsIn = (view) => [
    ...(isBlocked ? [createNeed('blocked', rule.after, `The checkpoint ${rule.after} must pass first`)] : []),
    ...unmet,
    ...removed.map((id) => createNeed('removed', id, explainRemoval(id, checkpoint, state))),
    ...openIn(view).filter((node) => !state.duplicates.has(node.id)).map((node) => needFor(node, checkpoint, view)),
  ];
  // A person who renews a waiver must see all that it lets through, so `needs` looks at the nodes without it.
  const needs = needsIn(isWaived ? { ...state, ...state.withoutWaiver(checkpoint) } : state);
  if (needs.length && note) needs.push(createNeed('requirement', checkpoint, note));

  // A gate with nothing to judge follows the checkpoint, so that a passed one has no open gate.
  for (const name of Object.values(rule.covers).flat()) gates[name] ??= !needs.length;

  const statusOf = (node) => state.results.get(node.id);
  const lapsed = removed.length || checked.some((item) => item.lapsed)
    || open.some((node) => statusOf(node).everApproved);
  let status = 'awaiting-approval';
  if (isBlocked) status = 'blocked';
  else if (!needs.length) status = 'passed';
  else if (isWaived) status = 'waived';
  else if (checkpoint === 'verified' && hasException(state)) status = 'waived';
  else if (open.some((node) => statusOf(node).status === 'rejected')) status = 'rejected';
  else if (lapsed) status = 'stale';
  else if (unmet.length) status = 'open';
  // `missing` says what has to be done: nothing under a waiver, and less than `needs` for one that is still blocked.
  const todo = isWaived ? needsIn(state) : needs;
  const missing = status === 'waived' ? [] : todo.map((need) => need.message);
  return { status, gates, missing, needs };
}

const hasException = (state) =>
  state.changeType === 'emergency' && state.decisions.some(({ data }) => isExceptionInForce(data, state.now));

/** The checks that an emergency still has to catch up on while its exception holds. */
function owedChecks(state, checkpoints) {
  if (checkpoints.verified?.status !== 'waived' || !hasException(state)) return [];
  return checkpoints.verified.needs.filter((need) => need.kind === 'check').map((need) => need.id);
}

// ---- Results

/**
 * The needs without the rule they come from. It only helps to find the next step, so the digest and the
 * approval codes leave it out: they stay the same when a rule gets another name.
 */
const withoutRules = (needs) => needs.map(({ rule, ...need }) => need);

/** A short hash of the whole status. */
function digestOf(status) {
  const checkpoints = Object.fromEntries(Object.entries(status.checkpoints)
    .map(([name, checkpoint]) => [name, { ...checkpoint, needs: withoutRules(checkpoint.needs) }]));
  return sha256(canonicalJson({ ...status, checkpoints })).slice(0, 12);
}

function describeProblems(state, checkpoints) {
  const { nodes, duplicates, looped, dependencies } = state;
  const missingDeps = [...nodes.values()].flatMap((node) =>
    [...new Set(node.deps)].filter((id) => !nodes.has(id)).map((id) => `${node.id} in ${node.file}: missing dependency ${id}`));
  const uncovered = [...nodes.values()].flatMap((node) => {
    const reason = explainUncovered(node, state.changeType);
    return reason ? [`${node.id} in ${node.file} ${reason}`] : [];
  });
  return [
    ...state.configErrors,
    ...[...duplicates].map(([id, list]) => `duplicate ID ${id} in ${list.map((node) => node.file).join(', ')}`),
    ...missingDeps,
    ...findCycles(looped, dependencies).map((cycle) => `dependency cycle: ${cycle.join(' -> ')}`),
    ...uncovered,
    ...checkpoints.flatMap((name) => removedNodes(name, state).map((id) => {
      const { node, signer } = newPlace(id, state);
      const unsigned = node ? 'has a kind now that no checkpoint here signs' : 'no longer exists';
      return `${id} was covered by a decision for ${name} and ${signer ? `is signed at ${signer} now` : unsigned}`;
    })),
  ];
}

/**
 * True when a bug fix or refactor touches a component that some decision names: one of its own, or
 * one of the project or another feature with a file that matches `sources` or that evidence of this
 * change names. Also true when a file that cannot be read may hold such a component.
 */
function touchesComponent(root, owner, state) {
  if (!REPAIRS.includes(state.changeType)) return false;
  if (state.invalid.length) return true;
  const checked = new Set(state.evidence.flatMap((record) => Object.keys(record.sources)).map(pathKey));
  const isTouched = (file) =>
    checked.has(pathKey(file)) || state.sources.some((glob) => matchGlob(path.posix.normalize(file), glob));

  return [PROJECT, ...featureSlugs(root)].some((name) => {
    const { nodes, duplicates, invalid } =
      name === PROJECT ? loadProject(root) : loadFeature(root, name, { withProject: false });
    const components = [...nodes.values(), ...[...duplicates.values()].flat()].filter((node) =>
      node.kind === 'PCMP' && (name === owner || (node.data.files ?? []).some(isTouched)));
    if (!components.length && !invalid.length) return false;

    const unreadable = [];
    const decisions = readOwn(root, name, 'decisions', decisionSchema, unreadable).map(({ data }) => data);
    if (components.length && unreadable.length) return true;
    const isDecided = (node) => decisions.some((data) => Object.hasOwn(data.covers, node.id));
    const isLost = (id) => !nodes.has(id);
    return components.some(isDecided) || (invalid.length > 0 && decisions.some((data) =>
      ['foundation', 'handoff'].includes(data.checkpoint) && Object.keys(data.covers).some(isLost)));
  });
}

function derive(root, owner, scope, now) {
  const state = loadState(root, owner, scope, now);
  Object.assign(state, judgeNodes(state));
  state.touchesComponent = touchesComponent(root, owner, state);

  const names = Object.keys(CHECKPOINTS).filter((name) => CHECKPOINTS[name].scope === scope);
  const checkpoints = {};
  for (const name of names) checkpoints[name] = judgeCheckpoint(name, state, checkpoints);
  // Deleting all project files makes the foundation not-applicable, but a person should hear of it.
  const judged = names.filter((name) => name === 'foundation' || checkpoints[name].status !== 'not-applicable');
  const status = {
    feature: String(owner),
    changeType: state.changeType,
    nodes: Object.fromEntries([...state.results].map(([id, result]) => [id, result.status])),
    checkpoints,
    owed: owedChecks(state, checkpoints),
    invalid: state.invalid,
    problems: describeProblems(state, judged),
  };
  return { ...status, digest: digestOf(status) };
}

/** The status of a feature, computed from its files. Bad input ends up in `invalid` or `problems`. */
const deriveFeature = (root, slug, { now = new Date() } = {}) => derive(root, slug, 'feature', now);

/** The status of the project-wide files: the same form with only the checkpoint "foundation". */
const deriveProject = (root, { now = new Date() } = {}) => derive(root, PROJECT, 'project', now);

/**
 * The `covers` of a decision about everything that the checkpoint covers now. `owner` is a slug or
 * "project". For "verified", which only a waiver can cover: the handoff nodes and their files.
 */
function coversFor(root, owner, checkpoint) {
  const scope = owner === PROJECT ? 'project' : 'feature';
  return coversOf(checkpoint, scope, { ...load(root, owner, scope), fileHash: (rel) => hashProjectFile(root, rel) });
}

module.exports = { coversFor, deriveFeature, deriveProject, withoutRules };
