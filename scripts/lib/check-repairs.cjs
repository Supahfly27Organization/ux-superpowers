'use strict';

const { PROJECT } = require('./artifacts.cjs');
const { DESIGNED, isSettled } = require('./gates.cjs');
const { docsFolder } = require('./merge-base.cjs');
const { uxCommand } = require('./paths.cjs');

const statusCommand = (owner) => uxCommand(owner ? `status ${owner}` : 'status');

/**
 * The repairs that this change is part of: those whose folder it touches, and those that alone claim
 * one of its UI files. A finished repair elsewhere in the project says nothing about this change.
 * `finished` holds the designed work of this change that is approved as it is now.
 */
function repairsOf(changed, ui, head) {
  const typeOf = (slug) => head.features.get(slug).changeType;
  const isDesigned = (slug) => DESIGNED.includes(typeOf(slug));
  const changedIn = (folders) => [...head.features.keys()].filter((slug) =>
    changed.some(({ path: file }) => file.startsWith(`${docsFolder(slug)}/`)
      && !folders.some((folder) => file.startsWith(`${docsFolder(slug)}/${folder}/`))));
  const touched = changedIn([]);
  const alone = ui.filter(({ claims }) => !claims.some(isDesigned)).flatMap(({ claims }) => claims);
  const repairs = [...new Set([...touched, ...alone])].filter(head.isRepair).sort();
  // A repair records results for designed features, so results alone do not make their folder designed work.
  const finished = changedIn(['evidence', 'findings']).filter((slug) =>
    isDesigned(slug) && isSettled(head.status(slug).checkpoints.handoff));
  return { repairs, finished };
}

/** True when the change of an approved node belongs to designed work that this change also approves. */
function isDesignWork({ owner, id }, head, finished, changed) {
  if (owner !== PROJECT) {
    return finished.includes(owner) && (head.status(owner).nodes[id] ?? 'approved') === 'approved';
  }
  const { nodes, checkpoints } = head.projectStatus();
  if (Object.hasOwn(nodes, id)) return nodes[id] === 'approved';
  // A node that is gone has no status of its own: the foundation has to be decided again.
  return checkpoints.foundation.status === 'passed'
    && changed.some(({ path: file }) => file.startsWith(`${docsFolder(PROJECT)}/decisions/`));
}

/**
 * The levels that a node which its own level no longer has moved to as it was. Only the project and
 * designed features count, and only where a checkpoint covers it: anywhere else it is only parked.
 */
function newPlacesOf({ owner, id, own, moved }, head) {
  if (head.definitions.get(owner)?.has(id)) return [];
  const isPlace = (level) => level === PROJECT || DESIGNED.includes(head.features.get(level).changeType);
  const isSame = (found) => found.isCovered && (found.own === own || found.own === moved);
  return [...head.definitions].filter(([level, byId]) => isPlace(level) && (byId.get(id) ?? []).some(isSame))
    .map(([level]) => level);
}

/** An approved node is unchanged while its own level still has it as it was, or a new place has approved it. */
function isUnchanged(node, head) {
  const here = head.definitions.get(node.owner)?.get(node.id);
  if (here) return here.every(({ own }) => own === node.own || own === node.moved);
  const statusIn = (level) => (level === PROJECT ? head.projectStatus() : head.status(level));
  return newPlacesOf(node, head).some((level) => statusIn(level).nodes[node.id] === 'approved');
}

/** Features that were designed work at the merge base and are not any more. */
const demotedFeatures = (before, head) => [...before.features]
  .filter(([slug, { changeType }]) => DESIGNED.includes(changeType)
    && head.features.has(slug) && !DESIGNED.includes(head.features.get(slug).changeType))
  .map(([slug]) => slug);

/**
 * A bug fix or refactor adds no UI and leaves every approved node as it was, and so does an emergency
 * without an exception. A feature that stops being designed work leaves the nodes it had approved.
 * With several repairs in one change, the one that claims an added file is blamed for it. An emergency with
 * an exception may add the files that it claims and no blamed repair does, and change its own approved nodes.
 */
function checkRepairs({ changed, renamed, before }, ui, head, retired) {
  const { repairs, finished } = repairsOf(changed, ui, head);
  const demoted = demotedFeatures(before, head);
  if (!repairs.length && !demoted.length) return [];
  const [first] = repairs;
  const typeOf = (slug) => head.features.get(slug).changeType;
  const message = (slug, file, what, way, next = statusCommand(slug)) => `${file}: the ${typeOf(slug)} "${slug}" `
    + `${what}. Set changeType in ${docsFolder(slug)}/feature.json ${way}. Next: ${next}`;
  const blame = (file, what, { orApprove = '', by: repair = first } = {}) => {
    const way = `to feature or redesign${orApprove}`;
    if (typeOf(repair) !== 'emergency') return message(repair, file, what, way);
    return message(repair, file, `${what}, and no exception of a person is in force`, `${way}, or ask a person for an exception`,
      uxCommand(`exception ${repair} --reason <reason> --until <date>`));
  };

  const arrived = new Set(renamed.values());
  const claimant = ({ claims }) => repairs.find((slug) => claims.includes(slug));
  const isExcepted = (item) => !claimant(item) && item.claims.some(head.hasException);
  const added = !first ? [] : ui
    .filter((item) => item.status === 'A' && !arrived.has(item.file)
      && !item.claims.some((name) => finished.includes(name)) && !isExcepted(item))
    .map((item) => blame(item.file, 'adds a UI file', { by: claimant(item) }));
  const edited = before.approved
    .filter((node) => !retired.includes(node.owner) && (first || demoted.includes(node.owner)))
    .filter((node) => !isUnchanged(node, head) && !isDesignWork(node, head, finished, changed))
    .filter(({ owner }) => demoted.includes(owner) || !head.features.has(owner) || !head.hasException(owner))
    .map((node) => {
      const { owner, id, file } = node;
      const orApprove = newPlacesOf(node, head).length ? ', or have it approved in its new place' : '';
      if (!demoted.includes(owner)) return blame(file, `changes or removes the approved ${id}`, { orApprove });
      const { changeType } = before.features.get(owner);
      const what = `was a ${changeType} at the merge base, and this change changes or removes the approved ${id}`;
      return message(owner, file, what, `back to ${changeType}${orApprove}`);
    });
  return [...added, ...edited];
}

module.exports = { checkRepairs, statusCommand };
