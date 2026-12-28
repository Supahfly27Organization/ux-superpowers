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

/** An approved node is unchanged while its own level still has it as it was, or has moved it away whole. */
function isUnchanged({ owner, id, own, moved }, head) {
  const here = head.definitions.get(owner)?.get(id);
  if (here) return here.every((found) => found === own || found === moved);
  return head.anywhere.has(`${id} ${own}`) || head.anywhere.has(`${id} ${moved}`);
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
    .filter((node) => !isUnchanged(node, head) && !isDesignWork(node, head, finished, changed))
    .map((node) => message(node.file, `changes or removes the approved ${node.id}`));
  return [...added, ...edited];
}

module.exports = { SETTLED, checkRepairs, statusCommand };
