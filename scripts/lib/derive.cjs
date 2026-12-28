'use strict';

const path = require('node:path');
const { PROJECT, ARCHITECTURE_FILE, featureDir, hashProjectFile, loadFeature, loadProject } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { CHECKPOINTS, DESIGNED, checkNeed, checkpointOf, needsOf, typeOf } = require('./gates.cjs');
const { canonicalJson, sha256 } = require('./hash.cjs');
const { layout, matchGlob, toRel } = require('./paths.cjs');
const { readRecords } = require('./records.cjs');
const decisionSchema = require('../../schemas/decision.schema.json');
const evidenceSchema = require('../../schemas/evidence.schema.json');
const findingSchema = require('../../schemas/finding.schema.json');

const DECIDES_NODES = ['approve', 'reject'];
const RANK = Object.fromEntries(Object.keys(CHECKPOINTS).map((name, i) => [name, i]));
const time = (record) => Date.parse(record.at);

// ---- Reading

/** The records of one kind. A record that cannot be trusted is invalid, because it may have been a rejection. */
function readOwn(root, owner, folder, schema, invalid) {
  const base = owner === PROJECT ? layout(root).project : featureDir(root, owner);
  if (!base) return [];
  const dir = path.join(base, folder);
  const { records, problems } = readRecords(dir, schema);
  for (const problem of problems) {
    const [name, ...rest] = problem.split(': ');
    invalid.push({ file: toRel(root, name === folder ? dir : path.join(dir, name)), message: rest.join(': ') });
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
  const { feature, nodes, invalid, duplicates } = load(root, owner, scope);
  const { config, errors } = loadConfig(root);
  // The defaults may be looser than the policy that cannot be read, so then only people can approve.
  const approvals = errors.length ? {} : config.approvals;

  const decisions = [...new Set([PROJECT, owner])]
    .flatMap((name) => readOwn(root, name, 'decisions', decisionSchema, invalid))
    .filter(({ data }) => isAllowed(data, approvals));
  const recordProblems = [];
  const read = (folder, schema) => readOwn(root, owner, folder, schema, recordProblems).map(({ data }) => data);
  const evidence = read('evidence', evidenceSchema);
  const findings = read('findings', findingSchema);

  const dependents = new Map([...nodes.keys()].map((id) => [id, []]));
  for (const node of nodes.values()) {
    for (const id of new Set(node.deps)) dependents.get(id)?.push(node.id);
  }
  const hashes = new Map();
  return {
    now: now.getTime(),
    // An unreadable feature.json gets the strictest rules.
    changeType: scope === 'project' ? PROJECT : feature?.changeType ?? 'unknown',
    sources: feature?.sources ?? [],
    modules: config.modules,
    nodes,
    duplicates,
    decisions,
    evidence,
    findings,
    invalid: [...invalid, ...recordProblems],
    recordProblems,
    configErrors: errors,
    dependents: (id) => dependents.get(id) ?? [],
    dependencies: (id) => nodes.get(id)?.deps ?? [],
    fileHash: (rel) => {
      if (!hashes.has(rel)) hashes.set(rel, hashProjectFile(root, rel));
      return hashes.get(rel);
    },
  };
}

// ---- Nodes

/** The hashes a decision about these nodes records. A missing dependency has no hash. */
function hashesOf(nodes, checkpoint, scope) {
  const covered = [...nodes.values()].filter((node) => node.scope === scope && checkpointOf(node) === checkpoint);
  return Object.fromEntries(covered.map((node) => {
    const deps = node.deps.filter((id) => nodes.has(id)).map((id) => [id, nodes.get(id).own]);
    return [node.id, { own: node.own, deps: Object.fromEntries(deps) }];
  }));
}

/** The dependencies whose hash differs from the one a decision recorded, added and removed ones included. */
function changedDeps(node, recorded, nodes) {
  const ids = new Set([...node.deps, ...Object.keys(recorded)]);
  return [...ids].filter((id) => {
    const current = node.deps.includes(id) ? nodes.get(id)?.own : null;
    return current !== (Object.hasOwn(recorded, id) ? recorded[id] : null);
  });
}

/**
 * The status that follows from the node's own decisions. Decisions are matched by hash, never by
 * time: two merged branches give the same result in any order.
 */
function judge(node, decisions, nodes) {
  if (!decisions.length) return { status: 'draft', rejections: [] };
  const everApproved = decisions.some(({ data }) => data.decision === 'approve');
  const about = decisions
    .filter(({ data }) => data.covers[node.id].own === node.own)
    .map((record) => ({ ...record, changed: changedDeps(node, record.data.covers[node.id].deps, nodes) }));
  if (!about.length) return { status: 'changed', everApproved, rejections: [] };
  const same = about.filter(({ changed }) => !changed.length);
  if (!same.length) return { status: 'suspect', everApproved, changed: about.at(-1).changed, rejections: [] };

  const overridden = new Set(same
    .filter(({ data }) => data.decision === 'approve' && data.approver.type === 'human')
    .flatMap(({ data }) => data.supersedes ?? []));
  const rejections = same.filter(({ file, data }) => data.decision === 'reject' && !overridden.has(file));
  return { status: rejections.length ? 'rejected' : 'approved', everApproved, rejections };
}

/** Node IDs with dependencies first. `looped` holds those that are in a cycle or depend on one. */
function sortByDependency({ nodes, dependents }) {
  const waiting = new Map([...nodes.values()].map((node) =>
    [node.id, new Set(node.deps.filter((id) => nodes.has(id))).size]));
  const sorted = [...nodes.keys()].filter((id) => !waiting.get(id));
  for (const id of sorted) {
    for (const other of dependents(id)) {
      waiting.set(other, waiting.get(other) - 1);
      if (!waiting.get(other)) sorted.push(other);
    }
  }
  const done = new Set(sorted);
  return { sorted, looped: new Set([...nodes.keys()].filter((id) => !done.has(id))) };
}

/** One example per group of looped nodes, such as [A, B, A]. */
function findCycles(looped, dependencies) {
  const seen = new Set();
  const cycles = [];
  for (const start of looped) {
    const walk = [];
    let id = start;
    while (!seen.has(id)) {
      seen.add(id);
      walk.push(id);
      // A looped node always has a looped dependency.
      id = dependencies(id).find((dep) => looped.has(dep));
    }
    if (walk.includes(id)) cycles.push([...walk.slice(walk.indexOf(id)), id]);
  }
  return cycles;
}

/** An unexpired waiver of exactly the current content that also names every rejection of it. */
function hasWaiver(checkpoint, state, results) {
  const covers = hashesOf(state.nodes, checkpoint, CHECKPOINTS[checkpoint].scope);
  const rejections = Object.keys(covers).flatMap((id) => results.get(id).rejections.map(({ file }) => file));
  return state.decisions.some(({ data }) =>
    data.decision === 'waive' && data.checkpoint === checkpoint && Date.parse(data.expires) > state.now
      && canonicalJson(data.covers) === canonicalJson(covers)
      && rejections.every((file) => data.supersedes?.includes(file)));
}

function judgeNodes(state) {
  const { nodes, decisions, duplicates } = state;
  const { sorted, looped } = sortByDependency(state);
  const signed = decisions.filter(({ data }) => DECIDES_NODES.includes(data.decision));
  const results = new Map();
  for (const node of nodes.values()) {
    const checkpoint = checkpointOf(node);
    const own = signed.filter(({ data }) => data.checkpoint === checkpoint && Object.hasOwn(data.covers, node.id));
    results.set(node.id, { ...judge(node, own, nodes), rank: checkpoint ? RANK[checkpoint] : -1 });
  }
  const waived = new Set(Object.keys(CHECKPOINTS).filter((name) => hasWaiver(name, state, results)).map((name) => RANK[name]));

  // `open` is the earliest checkpoint with an unsettled node among everything a node depends on.
  // Only nodes of the same or an earlier checkpoint hold a node: later ones wait for it instead.
  for (const id of [...sorted, ...looped]) {
    const result = results.get(id);
    result.open = Infinity;
    for (const dep of nodes.get(id).deps) {
      const other = results.get(dep);
      if (!other) continue;
      const unsettled = other.status !== 'approved' && !waived.has(other.rank);
      result.open = Math.min(result.open, other.open ?? Infinity, unsettled ? other.rank : Infinity);
    }
    const ambiguous = looped.has(id) || duplicates.has(id);
    if (result.status === 'approved' && (ambiguous || result.open <= result.rank)) result.status = 'held';
  }
  return { results, waived, looped };
}

// ---- Checkpoints

/** Nodes that a decision covered and that are gone or belong elsewhere now, with no later approval. */
function removedNodes(checkpoint, state) {
  const decisions = state.decisions.filter(({ data }) =>
    data.checkpoint === checkpoint && DECIDES_NODES.includes(data.decision));
  const approvals = decisions.filter(({ data }) => data.decision === 'approve');
  const lastApproval = Math.max(...approvals.map(({ data }) => time(data)));
  const isGone = ([id, { own }]) => {
    const node = state.nodes.get(id);
    return !node || (node.own !== own && checkpointOf(node) !== checkpoint);
  };
  const recent = decisions.filter(({ data }) => !(time(data) < lastApproval));
  return [...new Set(recent.flatMap(({ data }) => Object.entries(data.covers).filter(isGone).map(([id]) => id)))].sort();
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
    return `${name} was rejected (${rejections.at(-1).data.reason}): change it, then request approval again`;
  }
  if (state.duplicates.has(node.id)) return `${name} is defined more than once: keep one definition`;
  if (state.looped.has(node.id)) return `${name} is in a dependency cycle or depends on one: break the cycle`;
  const open = [...new Set(node.deps)].filter((id) => state.results.get(id).status !== 'approved');
  return `${name} waits for ${open.join(', ') || 'an indirect dependency'}: settle that first`;
}

/** The status of one checkpoint. `done` holds the statuses of the earlier ones. */
function judgeCheckpoint(checkpoint, state, done) {
  const rule = CHECKPOINTS[checkpoint];
  const type = state.changeType === 'unknown' ? 'feature' : state.changeType;
  if (!rule.appliesTo.includes(type)) return { status: 'not-applicable', gates: {}, missing: [] };

  const gates = {};
  const mark = (names, isMet) => { for (const name of names) gates[name] = (gates[name] ?? true) && isMet; };

  const before = done[rule.after]?.status;
  const isBlocked = before !== undefined && !['passed', 'waived', 'not-applicable'].includes(before);
  const missing = isBlocked ? [`The checkpoint ${rule.after} must pass first`] : [];

  // An unreadable record matters to every change, an unreadable artifact only to designed work.
  const isDesigned = type === PROJECT || DESIGNED.includes(type);
  const invalid = (isDesigned ? state.invalid : state.recordProblems).map(({ file, message }) => `Repair ${file}: ${message}`);
  const needs = needsOf(checkpoint, state).map((need) => ({ need, ...checkNeed(need, state) }));
  for (const { need, missing: list } of needs) mark(need.gates, !list.length);
  const unmet = [...invalid, ...needs.flatMap((need) => need.missing)];

  const covered = [...state.nodes.values()].filter((node) => checkpointOf(node) === checkpoint);
  const removed = removedNodes(checkpoint, state);
  if (checkpoint === 'foundation' && !covered.length && !invalid.length && !removed.length) {
    return { status: 'not-applicable', gates: {}, missing: [] };
  }
  if (!covered.length && Object.keys(rule.covers).length) unmet.push(`There is nothing to approve for ${checkpoint} yet`);
  const open = covered.filter((node) => state.results.get(node.id).status !== 'approved');
  for (const node of covered) mark(rule.covers[typeOf(node)], !open.includes(node));

  missing.push(
    ...unmet,
    ...removed.map((id) =>
      `${id} was removed after a decision for ${checkpoint}: restore it, or request approval for ${checkpoint} again`),
    ...open.map((node) => explain(node, checkpoint, state)),
  );

  // A gate with nothing to judge follows the checkpoint, so that a passed one has no open gate.
  for (const name of Object.values(rule.covers).flat()) gates[name] ??= !missing.length;

  const statusOf = (node) => state.results.get(node.id);
  const lapsed = removed.length || needs.some((need) => need.lapsed)
    || open.some((node) => statusOf(node).everApproved);
  let status = 'awaiting-approval';
  if (isBlocked) status = 'blocked';
  else if (!missing.length) status = 'passed';
  else if (state.waived.has(RANK[checkpoint])) status = 'waived';
  else if (checkpoint === 'verified' && hasException(state)) status = 'waived';
  else if (open.some((node) => statusOf(node).status === 'rejected')) status = 'rejected';
  else if (lapsed) status = 'stale';
  else if (unmet.length) status = 'open';
  return { status, gates, missing: status === 'waived' ? [] : missing };
}

const hasException = (state) =>
  state.changeType === 'emergency' && state.decisions.some(({ data }) =>
    data.decision === 'exception' && data.checkpoint === 'verified' && Date.parse(data.expires) > state.now);

/** The checks that an emergency still has to catch up on while its exception holds. */
function owedChecks(state, checkpoints) {
  if (checkpoints.verified?.status !== 'waived' || !hasException(state)) return [];
  return needsOf('verified', state)
    .filter((need) => need.check === 'evidence' && checkNeed(need, state).missing.length)
    .map((need) => need.name);
}

// ---- Results

function describeProblems(state, checkpoints) {
  const { nodes, duplicates, looped, dependencies } = state;
  const missingDeps = [...nodes.values()].flatMap((node) =>
    [...new Set(node.deps)].filter((id) => !nodes.has(id)).map((id) => `${node.id} in ${node.file}: missing dependency ${id}`));
  const uncovered = [...nodes.values()].filter((node) => !checkpointOf(node)).map((node) => {
    const hint = typeOf(node) === 'architecture' ? `: the architecture belongs in project/${ARCHITECTURE_FILE}` : '';
    return `${node.id} in ${node.file} has the kind ${typeOf(node)}, which cannot be approved at this level${hint}`;
  });
  return [
    ...state.configErrors,
    ...[...duplicates].map(([id, files]) => `duplicate ID ${id} in ${files.join(', ')}`),
    ...missingDeps,
    ...findCycles(looped, dependencies).map((cycle) => `dependency cycle: ${cycle.join(' -> ')}`),
    ...uncovered,
    ...checkpoints.flatMap((name) =>
      removedNodes(name, state).map((id) => `${id} was covered by a decision for ${name} and no longer exists`)),
  ];
}

/**
 * True when a PCMP node has a decision and is in this feature, or is in the project and lists a file
 * that the feature touches. Also true when a file is invalid, because it may hold such a component.
 */
function touchesComponent({ nodes, sources, results, invalid }) {
  const isTouched = (file) => sources.some((glob) => matchGlob(file, glob));
  return invalid.length > 0 || [...nodes.values()].some((node) =>
    node.kind === 'PCMP' && results.get(node.id).status !== 'draft'
      && (node.scope === 'feature' || (node.data.files ?? []).some(isTouched)));
}

function derive(root, owner, scope, now) {
  const state = loadState(root, owner, scope, now);
  Object.assign(state, judgeNodes(state));
  state.touchesComponent = touchesComponent(state);

  const names = Object.keys(CHECKPOINTS).filter((name) => CHECKPOINTS[name].scope === scope);
  const checkpoints = {};
  for (const name of names) checkpoints[name] = judgeCheckpoint(name, state, checkpoints);
  const applicable = names.filter((name) => checkpoints[name].status !== 'not-applicable');
  const status = {
    feature: String(owner),
    changeType: state.changeType,
    nodes: Object.fromEntries([...state.results].map(([id, result]) => [id, result.status])),
    checkpoints,
    owed: owedChecks(state, checkpoints),
    invalid: state.invalid,
    problems: describeProblems(state, applicable),
  };
  return { ...status, digest: sha256(canonicalJson(status)).slice(0, 12) };
}

/** The status of a feature, computed from its files. Bad input ends up in `invalid` or `problems`. */
const deriveFeature = (root, slug, { now = new Date() } = {}) => derive(root, slug, 'feature', now);

/** The status of the project-wide files: the same form with only the checkpoint "foundation". */
const deriveProject = (root, { now = new Date() } = {}) => derive(root, PROJECT, 'project', now);

/** The `covers` of a decision about everything that the checkpoint covers now. `owner` is a slug or "project". */
function coversFor(root, owner, checkpoint) {
  const scope = owner === PROJECT ? 'project' : 'feature';
  return hashesOf(load(root, owner, scope).nodes, checkpoint, scope);
}

module.exports = { coversFor, deriveFeature, deriveProject };
