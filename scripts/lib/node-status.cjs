'use strict';

const { PROJECT } = require('./artifacts.cjs');
const { CHECKPOINTS, checkpointOf, isOpenCritical, neverWaivedBy, signersOf } = require('./gates.cjs');
const { canonicalJson } = require('./hash.cjs');
const { findCauses } = require('./waits-for.cjs');

const RANK = Object.fromEntries(Object.keys(CHECKPOINTS).map((name, i) => [name, i]));
// Below every checkpoint, so that a node that nothing can approve holds everything that uses it.
const UNCOVERED = -1;

const rankOf = (node, changeType) => RANK[checkpointOf(node, changeType)] ?? UNCOVERED;
const time = (record) => Date.parse(record.at);
const latest = (records) => records.reduce((a, b) => (time(b.data) < time(a.data) ? a : b));

/** True for a decision that judges nodes, as opposed to a waiver or an exception. */
const isSigned = ({ data }) => ['approve', 'reject'].includes(data.decision);

/**
 * The hashes that a decision for this checkpoint records. A missing dependency has no hash. The
 * checkpoint "verified" has no nodes of its own: a waiver of it is bound to the handoff and to the
 * component files, as `file:<path>`. A file that does not exist has the value "missing".
 */
function coversOf(checkpoint, scope, { nodes, changeType, fileHash }) {
  const source = checkpoint === 'verified' ? 'handoff' : checkpoint;
  const covered = [...nodes.values()].filter((node) => node.scope === scope && checkpointOf(node, changeType) === source);
  const covers = Object.fromEntries(covered.map((node) => {
    const deps = node.deps.filter((id) => nodes.has(id)).map((id) => [id, nodes.get(id).own]);
    return [node.id, { own: node.own, deps: Object.fromEntries(deps) }];
  }));
  if (checkpoint !== 'verified') return covers;
  for (const file of covered.filter((node) => node.kind === 'PCMP').flatMap((node) => node.data.files ?? [])) {
    covers[`file:${file}`] = { own: fileHash(file) ?? 'missing', deps: {} };
  }
  return covers;
}

/** A dependency of a checkpoint after this rank is signed there, so its content does not matter to a node signed here. */
const isLater = (rank, dep, { nodes, changeType }) => nodes.has(dep) && rankOf(nodes.get(dep), changeType) > rank;

/** The dependencies that differ from those a decision recorded, added and removed ones included. */
function changedDeps(node, { checkpoint, covers }, state) {
  const recorded = covers[node.id].deps;
  const ids = new Set([...node.deps, ...Object.keys(recorded)]);
  return [...ids].filter((id) => {
    if (!node.deps.includes(id) || !Object.hasOwn(recorded, id)) return true;
    return state.nodes.get(id)?.own !== recorded[id] && !isLater(RANK[checkpoint], id, state);
  });
}

/**
 * The status that follows from the node's own decisions. Decisions are matched by hash, never by
 * time: two merged branches give the same result in any order.
 *
 * An approval counts for its own checkpoint. A rejection, and what a person says to override it, is
 * about the content: it also counts from a checkpoint that covers the node in another type of work.
 */
function judge(node, signed, state) {
  const checkpoint = checkpointOf(node, state.changeType);
  const signers = signersOf(node);
  const decisions = signed.filter(({ data }) => signers.includes(data.checkpoint) && Object.hasOwn(data.covers, node.id));
  const isHere = ({ data }) => data.checkpoint === checkpoint;
  const everApproved = decisions.some((record) => isHere(record) && record.data.decision === 'approve');
  const about = decisions
    .filter(({ data }) => data.covers[node.id].own === node.own)
    .map((record) => ({ ...record, changed: changedDeps(node, record.data, state) }));
  const same = about.filter(({ changed }) => !changed.length);
  // Also when something the node depends on has changed since: the person knew the rejection.
  const overridden = new Set(about
    .filter(({ data }) => data.decision === 'approve' && data.approver.type === 'human')
    .flatMap(({ data }) => data.supersedes ?? []));
  const rejections = same.filter(({ file, data }) => data.decision === 'reject' && !overridden.has(file));
  if (rejections.length) return { status: 'rejected', everApproved, rejections };

  const result = (status, more) => ({ status, everApproved, rejections: [], ...more });
  const here = about.filter(isHere);
  if (here.some(({ data, changed }) => data.decision === 'approve' && !changed.length)) return result('approved');
  // Without a decision here, or with only a rejection that was overridden elsewhere, nobody has approved it yet.
  if (!decisions.some(isHere) || here.some(({ changed }) => !changed.length)) return result('draft');
  if (!here.length) return result('changed');
  // The time only chooses which differences are shown.
  return result('suspect', { changed: latest(here).changed });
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

/** The IDs with several definitions, one of which the checkpoint covers. */
function duplicatesIn(checkpoint, { duplicates, changeType }) {
  return [...duplicates].filter(([, nodes]) => nodes.some((node) => checkpointOf(node, changeType) === checkpoint));
}

/** Covers in a form that is equal when a decision about one is still valid for the other. */
function comparable(covers, state) {
  const { nodes, changeType } = state;
  const rankIn = (id) => (nodes.has(id) ? rankOf(nodes.get(id), changeType) : Infinity);
  return canonicalJson(Object.fromEntries(Object.entries(covers).map(([id, { own, deps }]) =>
    [id, { own, deps: Object.entries(deps).filter(([dep]) => !isLater(rankIn(id), dep, state)).sort() }])));
}

/** The files of the rejections that hold for what a waiver would cover. */
function rejectionsOf(checkpoint, covers, state, results) {
  if (checkpoint !== 'verified') {
    return Object.keys(covers).flatMap((id) => results.get(id).rejections.map(({ file }) => file));
  }
  return state.decisions
    .filter(({ data }) => data.checkpoint === checkpoint && data.decision === 'reject'
      && Object.entries(data.covers).some(([id, { own }]) => Object.hasOwn(covers, id) && covers[id].own === own))
    .map(({ file }) => file);
}

/**
 * Whether the checkpoint has a waiver that counts: unexpired, of exactly the current content, for the
 * current type of work, and naming every rejection of the content. `note` says why a waiver that is
 * otherwise good does not count.
 */
function judgeWaiver(checkpoint, state, results) {
  const covers = coversOf(checkpoint, CHECKPOINTS[checkpoint].scope, state);
  const rejections = rejectionsOf(checkpoint, covers, state, results);
  const current = state.decisions.map(({ data }) => data).filter((data) =>
    data.decision === 'waive' && data.checkpoint === checkpoint && Date.parse(data.expires) > state.now
      && comparable(data.covers, state) === comparable(covers, state)
      && rejections.every((file) => data.supersedes?.includes(file)));
  if (!current.length) return {};

  const refuse = (reason) => ({ note: `The waiver of ${checkpoint} does not count: ${reason}` });
  // Another type has other needs, which the person who signed was not shown.
  const type = CHECKPOINTS[checkpoint].scope === PROJECT ? PROJECT : state.changeType;
  const waivers = current.filter(({ changeType }) => changeType === type);
  if (!waivers.length) {
    const given = current.at(-1).changeType;
    return refuse(given ? `it was given for the type ${given}, and the type is ${type} now`
      : 'its record does not say for which type of work it was given');
  }
  if (!state.isPolicyKnown) return refuse('config.json cannot be used, so it is unknown whether waivers are allowed');
  // With empty covers, a new node ends a waiver of the other checkpoints. Here a code change would not.
  if (checkpoint === 'verified' && !Object.keys(covers).length) {
    return refuse('there is no component contract or file that it could be bound to, so only its date would end it. '
      + 'Record the missing evidence instead');
  }
  const [damaged] = state.damagedRecords(checkpoint);
  if (damaged) return refuse(`${damaged.file} cannot be used, and it may have ended or rejected the waiver`);
  const entry = neverWaivedBy(checkpoint, state.neverWaive);
  if (entry) return refuse(`neverWaive in config.json lists ${entry}`);
  const [duplicate] = duplicatesIn(checkpoint, state);
  if (duplicate) return refuse(`${duplicate[0]} is defined more than once`);
  // The foundation is waived for the whole project, so a finding in one feature does not end it.
  const findings = (checkpoint === 'foundation' ? state.projectFindings : state.findings).filter(isOpenCritical);
  const isLaterThan = (waiver) => (finding) => !(time(finding) < time(waiver));
  if (waivers.some((waiver) => !findings.some(isLaterThan(waiver)))) return { isWaived: true };
  return refuse(`critical finding ${findings.find(isLaterThan(waivers.at(-1))).id} was recorded after it`);
}

/**
 * Adds to the nodes' own statuses what their dependencies mean for them, given the waived ranks.
 * results: Map<id, {status, rank, open, everApproved, changed, rejections}>
 */
function applyDependencies(judged, waivedRanks, { sorted, looped, ...state }) {
  const { nodes, duplicates } = state;
  const results = new Map([...judged].map(([id, result]) => [id, { ...result }]));
  const isSettled = (result) => result.status === 'approved' || waivedRanks.has(result.rank);

  // `open` is the earliest checkpoint with an unsettled node among everything a node depends on.
  // Only nodes of the same or an earlier checkpoint hold a node: later ones wait for it instead.
  for (const id of [...sorted, ...looped]) {
    const result = results.get(id);
    result.open = Infinity;
    for (const dep of nodes.get(id).deps) {
      const other = results.get(dep);
      if (!other) continue;
      result.open = Math.min(result.open, other.open ?? Infinity, isSettled(other) ? Infinity : other.rank);
    }
    const ambiguous = looped.has(id) || duplicates.has(id);
    if (result.status === 'approved' && (ambiguous || result.open <= result.rank)) result.status = 'held';
  }

  /** The nearest nodes that hold this one, seen through nodes that are settled or belong to a later checkpoint. */
  const holdersOf = (id) => {
    const { rank } = results.get(id);
    const holders = new Set();
    const through = new Set([id]);
    for (const current of through) {
      for (const dep of nodes.get(current).deps) {
        const other = results.get(dep);
        if (other && !isSettled(other) && other.rank <= rank) holders.add(dep);
        else if (other?.open <= rank) through.add(dep);
      }
    }
    return [...holders];
  };

  const causes = new Map();
  /** The IDs that an approval of the node's own checkpoint does not settle for it, sorted. */
  const waitsFor = (id) => {
    const { rank } = results.get(id);
    if (!causes.has(rank)) causes.set(rank, findCauses(rank, { ...state, sorted, looped, results, isSettled }));
    return [...causes.get(rank).get(id)].sort();
  };
  return { results, holdersOf, waitsFor };
}

/**
 * The status of every node, and which checkpoints are waived. `withoutWaiver(checkpoint)` gives the
 * same results, holdersOf and waitsFor as if that one checkpoint were not waived.
 */
function judgeNodes(state) {
  const { nodes, decisions } = state;
  const { sorted, looped } = sortByDependency(state);
  const signed = decisions.filter(isSigned);
  const judged = new Map();
  for (const node of nodes.values()) {
    judged.set(node.id, { ...judge(node, signed, state), rank: rankOf(node, state.changeType) });
  }
  const waivers = Object.fromEntries(Object.keys(CHECKPOINTS).map((name) => [name, judgeWaiver(name, state, judged)]));
  const waived = Object.keys(waivers).filter((name) => waivers[name].isWaived);
  const judgeUnder = (names) =>
    applyDependencies(judged, new Set(names.map((name) => RANK[name])), { ...state, sorted, looped });

  const current = judgeUnder(waived);
  const withoutWaiver = (checkpoint) =>
    (waived.includes(checkpoint) ? judgeUnder(waived.filter((name) => name !== checkpoint)) : current);
  return { ...current, waivers, looped, withoutWaiver };
}

/** The rejections of exactly this content that no person has overridden, as {file, data}, by the rule of judgeNodes. */
function openRejections(checkpoint, covers, { nodes, changeType, decisions }) {
  const signed = decisions.filter(isSigned);
  const results = new Map(Object.keys(covers).filter((id) => nodes.has(id)).map((id) =>
    [id, judge(nodes.get(id), signed, { nodes, changeType })]));
  const files = new Set(rejectionsOf(checkpoint, covers, { decisions }, results));
  return decisions.filter(({ file }) => files.has(file));
}

module.exports = { coversOf, duplicatesIn, findCycles, isSigned, judgeNodes, openRejections };
