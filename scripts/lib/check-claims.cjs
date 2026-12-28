'use strict';

const path = require('node:path');
const { DESIGNED, REPAIRS } = require('./gates.cjs');
const { isUiFile } = require('./mapping.cjs');
const { matchGlob, pathKey } = require('./paths.cjs');

/*
 * Who may release a changed UI file. Everything about that is decided here; check-ui.cjs only asks
 * whether those who may release it have done so.
 *
 * 1. Who claims the file at the head is asked about it (`judges`): a feature by its `sources` or by a
 *    component contract, the project by a component contract. An audit is never asked.
 * 2. Who had an approved claim at the merge base, and has none now, has lost it (`handover`). That
 *    holds the file back, whatever the others say, unless somebody has taken the file over.
 * 3. Only an approved contract takes a file over (`takersOf`). Nobody approves `sources`.
 */

const typeOf = (slug, head) => head.features.get(slug)?.changeType;
const isDesigned = (slug, head) => DESIGNED.includes(typeOf(slug, head));

/** `files` is a set or map with the path keys of the component files. */
const isClaimed = ({ sources, files }, file, key) => files.has(key) || sources.some((glob) => matchGlob(file, glob));

/** Every changed UI file with the features and the shared components that claim it at the head. */
function uiChanges(root, changed, head, { ui }) {
  return changed.filter(({ path: file }) => isUiFile(file, ui)).map(({ path: file, status }) => {
    const key = pathKey(path.join(root, file));
    const claims = [...head.features].filter(([, feature]) => isClaimed(feature, file, key)).map(([slug]) => slug);
    return { file, status, key, claims, components: head.shared.get(key) ?? [] };
  });
}

/** An audit changes nothing, so it does not speak for a file. */
const speakers = ({ claims }, head) => claims.filter((slug) => typeOf(slug, head) !== 'audit');

/** The claiming features to ask. A finished repair is not asked again about a file that designed work claims. */
function judges({ claims }, head, touched) {
  if (!claims.some((slug) => isDesigned(slug, head))) return claims;
  return claims.filter((slug) => !REPAIRS.includes(typeOf(slug, head)) || touched.has(slug));
}

/** True when designed work or the project still answers for the file once the feature `slug` is gone. */
const isHeldWithout = (slug, { claims, components }, head) =>
  components.length > 0 || claims.some((other) => other !== slug && isDesigned(other, head));

/**
 * Who can take the file over: a designed feature with a contract that lists it and a passed handoff,
 * which approves that contract, or a shared component. An unapproved one is an open issue of its own.
 */
const takersOf = ({ key, claims, components }, head) => [
  ...claims.filter((slug) => isDesigned(slug, head) && head.features.get(slug).files.has(key)
    && head.status(slug).checkpoints.handoff.status === 'passed'),
  ...components,
];

/**
 * The approved claims on a file which still exists that this change takes away, of designed features
 * and of shared components, and who has taken the file over. A feature that stops being designed work
 * loses all its claims; `type` then holds the one it had.
 */
function handover(root, item, head, { before, renamed }) {
  const { file, status, claims, components } = item;
  const previous = [...renamed].find(([, to]) => to === file)?.[0] ?? (status === 'A' ? null : file);
  if (status === 'D' || !previous) return { lost: [], takers: [] };
  const key = pathKey(path.join(root, previous));
  const keysOf = (files) => new Set(files.map((name) => pathKey(path.join(root, name))));
  const features = [...before.features]
    .filter(([slug, old]) => old.isApproved && DESIGNED.includes(old.changeType)
      && !(claims.includes(slug) && isDesigned(slug, head)))
    .filter(([, old]) => isClaimed({ sources: old.sources, files: keysOf(old.files) }, previous, key))
    .map(([slug, { changeType }]) => {
      // Without a readable feature.json the type is unknown, not changed.
      const isRetyped = ![undefined, 'unknown'].includes(typeOf(slug, head)) && !isDesigned(slug, head);
      return { kind: 'feature', name: slug, type: isRetyped ? changeType : null };
    });
  const shared = before.shared
    .filter(({ id, files }) => !components.includes(id) && keysOf(files).has(key))
    .map(({ id }) => ({ kind: 'shared component', name: id, type: null }));
  const lost = [...features, ...shared];
  return { lost, takers: lost.length ? takersOf(item, head) : [] };
}

module.exports = { handover, isHeldWithout, judges, speakers, uiChanges };
