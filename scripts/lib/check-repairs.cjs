'use strict';

const { PROJECT } = require('./artifacts.cjs');
const { DESIGNED, REPAIRS } = require('./gates.cjs');
const { docsFolder } = require('./merge-base.cjs');
const { uxCommand } = require('./paths.cjs');

const SETTLED = ['passed', 'waived', 'not-applicable'];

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
  const repairs = [...new Set([...touched, ...alone])].filter((slug) => REPAIRS.includes(typeOf(slug))).sort();
  // A repair records results for designed features, so results alone do not make their folder designed work.
  const finished = changedIn(['evidence', 'findings']).filter((slug) =>
    isDesigned(slug) && SETTLED.includes(head.status(slug).checkpoints.handoff.status));
  return { repairs, finished };
}

/** True when the change of an approved node belongs to designed work that this change also approves. */
function isDesignWork({ owner, id }, head, finished) {
  if (owner !== PROJECT) {
    return finished.includes(owner) && (head.status(owner).nodes[id] ?? 'approved') === 'approved';
  }
  const { nodes, checkpoints } = head.projectStatus();
  // A node that is gone has no status of its own, so the foundation answers for it.
  return finished.length > 0 && ['approved', ...SETTLED].includes(nodes[id] ?? checkpoints.foundation.status);
}

/** A bug fix or refactor adds no UI and leaves every approved node as it was. */
function checkRepairs({ changed, renamed, before }, ui, head, retired) {
  const { repairs, finished } = repairsOf(changed, ui, head);
  if (!repairs.length) return [];
  const [slug] = repairs;
  const message = (file, what) => `${file}: the ${head.features.get(slug).changeType} "${slug}" ${what}. Set changeType `
    + `in ${docsFolder(slug)}/feature.json to feature or redesign. Next: ${statusCommand(slug)}`;

  const arrived = new Set(renamed.values());
  const added = ui
    .filter(({ file, status, claims }) => status === 'A' && !arrived.has(file)
      && !claims.some((name) => finished.includes(name)))
    .map(({ file }) => message(file, 'adds a UI file'));
  const edited = before.approved
    .filter((node) => !retired.includes(node.owner))
    .filter(({ id, own, moved }) => !head.nodes.has(`${id} ${own}`) && !head.nodes.has(`${id} ${moved}`))
    .filter((node) => !isDesignWork(node, head, finished))
    .map((node) => message(node.file, `changes or removes the approved ${node.id}`));
  return [...added, ...edited];
}

module.exports = { SETTLED, checkRepairs, statusCommand };
