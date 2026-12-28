'use strict';

/** More causes than a person reads. The limit keeps very large cycles from filling the memory. */
const MAX_CAUSES = 100;
const NONE = new Set();

/** The union of some sets, up to the limit. A single set is shared rather than copied. */
function unite(sets) {
  const filled = [...new Set(sets.filter((set) => set.size))];
  if (!filled.length) return NONE;
  if (filled.length === 1 && filled[0].size <= MAX_CAUSES) return filled[0];
  const all = new Set();
  for (const set of filled) {
    for (const id of set) {
      if (all.size === MAX_CAUSES) return all;
      all.add(id);
    }
  }
  return all;
}

/**
 * Splits looped nodes into the members of cycles and the tails: nodes that only depend on a cycle,
 * dependencies first. A node between two cycles counts as a member.
 */
function splitLoops(looped, { dependencies, dependents }) {
  const members = new Set(looped);
  const uses = new Map([...looped].map((id) => [id, dependents(id).filter((other) => looped.has(other)).length]));
  const tails = [...looped].filter((id) => !uses.get(id));
  for (const id of tails) {
    members.delete(id);
    for (const dep of new Set(dependencies(id))) {
      if (!looped.has(dep)) continue;
      uses.set(dep, uses.get(dep) - 1);
      if (!uses.get(dep)) tails.push(dep);
    }
  }
  return { members, tails: tails.reverse() };
}

/**
 * For every node, the IDs it waits for that an approval of the checkpoint with this rank does not
 * settle: Map<id, Set<id>>. The search goes through items of the same checkpoint, settled items and
 * items of later checkpoints, and stops at the first outside cause.
 */
function findCauses(rank, { sorted, looped, results, isSettled, nodes, duplicates, dependencies, dependents }) {
  const causes = new Map();
  const isOpenHere = (id) => results.get(id).rank === rank && results.get(id).status !== 'approved';

  /** What a dependency adds to the node that uses it. */
  const through = (id) => {
    const isOutside = results.get(id).rank < rank || duplicates.has(id);
    const isCause = isOutside && results.get(id).rank <= rank && !isSettled(results.get(id));
    const behind = causes.get(id) ?? NONE;
    if (!isCause) return behind;
    return looped.has(id) ? unite([new Set([id]), behind]) : new Set([id]);
  };
  const causesOf = (id, deps) => unite([
    ...deps.filter((dep) => nodes.has(dep)).map(through),
    isOpenHere(id) ? new Set(deps.filter((dep) => !nodes.has(dep))) : NONE,
  ]);

  for (const id of sorted) causes.set(id, causesOf(id, dependencies(id)));

  const { members, tails } = splitLoops(looped, { dependencies, dependents });
  for (const start of members) {
    const reached = new Set([start]);
    const outside = [];
    for (const id of reached) {
      if (reached.size > MAX_CAUSES) break;
      const deps = dependencies(id);
      for (const dep of deps) if (members.has(dep)) reached.add(dep);
      outside.push(causesOf(id, deps.filter((dep) => !members.has(dep))));
    }
    causes.set(start, unite([reached, ...outside]));
  }
  for (const id of tails) causes.set(id, causesOf(id, dependencies(id)));
  return causes;
}

module.exports = { MAX_CAUSES, findCauses };
