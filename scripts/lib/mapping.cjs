'use strict';

const path = require('node:path');
const { PROJECT, featureSlugs, loadFeature, loadProject } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { deriveFeature, deriveProject } = require('./derive.cjs');
const { checkpointOf, typeOf } = require('./gates.cjs');
const { layout, matchGlob, samePath, toRel, uxCommand } = require('./paths.cjs');

const DOCS = 'docs/ux-superpowers';
// Where the files that only the plugin writes are kept. Elsewhere these are ordinary names, also for a feature.
const RECORD_GLOBS = ['project', 'features/*']
  .flatMap((owner) => ['decisions', 'evidence', 'findings'].map((folder) => `${DOCS}/${owner}/${folder}/**`));
/** What has to pass before code is written, in order. */
const BEFORE_CODE = ['structure', 'design', 'handoff'];
const SETTLED = ['passed', 'waived', 'not-applicable'];

const classification = (kind, features = [], components = []) => ({ kind, features, components });

/** True for a result of toRel that does not name something below the root. */
const isOutside = (rel) => rel === '' || rel === '..' || rel.startsWith('../') || path.isAbsolute(rel);

/** The feature folder, or "project", that a file under the docs folder belongs to. Null for any other. */
function ownerOf(root, absPath) {
  const { project, features } = layout(root);
  if (!isOutside(toRel(project, absPath))) return PROJECT;
  if (isOutside(toRel(features, absPath))) return null;
  const [folder] = toRel(features, absPath).split('/');
  // The folder as it is spelled on disk: records name their feature exactly.
  return featureSlugs(root).find((slug) => samePath(path.join(features, slug), path.join(features, folder))) ?? null;
}

/** True when the file is, or belongs to, a node that is approved now. */
function isApproved(root, owner, absPath) {
  const isProject = owner === PROJECT;
  const { nodes } = isProject ? loadProject(root) : loadFeature(root, owner);
  const holds = (node) => [node.file, ...(typeOf(node) === 'PROTO' ? node.data.files ?? [] : [])]
    .some((file) => samePath(path.resolve(root, file), absPath));
  const held = [...nodes.values()].filter(holds);
  if (!held.length) return false;
  const status = isProject ? deriveProject(root) : deriveFeature(root, owner);
  return held.some((node) => status.nodes[node.id] === 'approved');
}

function classifyDocs(root, absPath, rel) {
  if (RECORD_GLOBS.some((glob) => matchGlob(rel, glob))) return classification('record');
  const owner = ownerOf(root, absPath);
  if (owner && isApproved(root, owner, absPath)) return classification('approved-artifact', [owner]);
  return classification('not-ui');
}

/**
 * The components that list the file, else the features whose sources match it. A redesign of an
 * existing component has no component of its own yet, so it is named after the owners.
 */
function classifyUi(root, absPath, rel) {
  const components = new Set();
  const owners = new Set();
  const matching = [];
  const redesigns = [];
  const isListed = (node) => node.kind === 'PCMP'
    && (node.data.files ?? []).some((file) => samePath(path.resolve(root, file), absPath));
  const addListed = (nodes) => {
    const listed = [...nodes.values()].filter(isListed);
    for (const node of listed) components.add(node.id);
    return listed;
  };

  addListed(loadProject(root).nodes);
  for (const slug of featureSlugs(root)) {
    const { feature, nodes } = loadFeature(root, slug);
    if (addListed(nodes).some((node) => node.scope === 'feature')) owners.add(slug);
    if (!feature?.sources.some((glob) => matchGlob(rel, glob))) continue;
    matching.push(slug);
    if (feature.changeType === 'redesign') redesigns.push(slug);
  }

  if (components.size) {
    return classification('component', [...new Set([...owners, ...redesigns])], [...components].sort());
  }
  return matching.length ? classification('feature', matching) : classification('unknown-ui');
}

/**
 * True for a UI file: inside the project, not one of the plugin's documents, matched by
 * `ui.include` and not by `ui.exclude`. `rel` is relative to the project root, with forward slashes.
 */
function isUiFile(rel, { include, exclude }) {
  const matches = (glob) => matchGlob(rel, glob);
  return !isOutside(rel) && !matches(`${DOCS}/**`) && include.some(matches) && !exclude.some(matches);
}

/**
 * What a file is to the workflow. `components` holds PCMP node IDs. `root` must be the project that
 * holds the file, so pass findRoot(absPath): a worktree has its own. A file that is not UI is
 * answered from the config and its path alone, because every edit in a project asks.
 */
function classify(root, absPath) {
  const rel = toRel(root, absPath);
  // Outside the root: a glob that starts with `**/` would still match such a path.
  if (isOutside(rel)) return classification('not-ui');
  if (matchGlob(rel, `${DOCS}/**`)) return classifyDocs(root, absPath, rel);

  if (!isUiFile(rel, loadConfig(root).config.ui)) return classification('not-ui');
  return classifyUi(root, absPath, rel);
}

/**
 * True when the feature cannot get past `checkpoint` before the project-wide files are approved:
 * something it covers up to there depends on an unapproved shared node, or the handoff needs the
 * architecture.
 */
function waitsForFoundation(root, slug, checkpoint, project) {
  if (SETTLED.includes(project.checkpoints.foundation.status)) return false;
  const { nodes } = loadFeature(root, slug);
  const reached = BEFORE_CODE.slice(0, BEFORE_CODE.indexOf(checkpoint) + 1);
  const needed = new Set([...nodes.values()].filter((node) => reached.includes(checkpointOf(node))).map((node) => node.id));
  if (checkpoint === 'handoff' && loadConfig(root).config.modules.includes('frontend')) {
    for (const node of nodes.values()) if (typeOf(node) === 'architecture') needed.add(node.id);
  }
  // A set visits what is added while it is walked, so this follows the dependencies all the way.
  for (const id of needed) for (const dep of nodes.get(id)?.deps ?? []) needed.add(dep);
  return [...needed].some((id) => nodes.get(id)?.scope === 'project' && project.nodes[id] !== 'approved');
}

/** The command for a checkpoint: a request when it only lacks the signature, else what is missing. */
function nextCommand(owner, checkpoint, status) {
  if (status === 'awaiting-approval') return uxCommand(`request ${owner} ${checkpoint}`);
  return uxCommand(owner === PROJECT ? 'status' : `status ${owner}`);
}

const foundationCommand = (project) => nextCommand(PROJECT, 'foundation', project.checkpoints.foundation.status);

function featureIssue(root, slug, project, featureStatus) {
  const { checkpoints } = featureStatus(slug);
  if (SETTLED.includes(checkpoints.handoff.status)) return null;
  const holder = BEFORE_CODE.find((name) => !SETTLED.includes(checkpoints[name].status));
  const { status, missing } = checkpoints[holder];
  const shared = waitsForFoundation(root, slug, holder, project());
  return {
    feature: slug,
    checkpoint: 'handoff',
    message: `The feature ${slug} is not ready for code: its ${holder} checkpoint is ${status}. ${missing[0]}`,
    next: shared ? foundationCommand(project()) : nextCommand(slug, holder, status),
  };
}

/** The shared components among them that are not approved. A waived foundation releases them. */
function projectIssue(components, project) {
  const { nodes, checkpoints } = project();
  if (checkpoints.foundation.status === 'waived') return null;
  const open = components.filter((id) => Object.hasOwn(nodes, id) && nodes[id] !== 'approved');
  if (!open.length) return null;
  return {
    feature: PROJECT,
    checkpoint: 'foundation',
    message: `Not approved in the project foundation: ${open.join(', ')}`,
    next: foundationCommand(project()),
  };
}

/**
 * What stands in the way of editing a UI file. Anything else has no open issues and costs nothing.
 * A caller that asks about many files passes `derived`, so that each status is computed once.
 */
function openIssues(root, { kind, features, components }, derived = {}) {
  if (kind !== 'component' && kind !== 'feature') return [];
  const {
    featureStatus = (slug) => deriveFeature(root, slug), projectStatus = () => deriveProject(root),
  } = derived;
  let status;
  const project = () => (status ??= projectStatus());
  const issues = features.map((slug) => featureIssue(root, slug, project, featureStatus));
  if (components.length) issues.unshift(projectIssue(components, project));
  return issues.filter(Boolean);
}

module.exports = { classify, isUiFile, openIssues };
