'use strict';

const path = require('node:path');
const { PROJECT, contentFiles, featureSlugs, loadFeature, loadProject } = require('./artifacts.cjs');
const { beforeStructure } = require('./before-structure.cjs');
const { loadConfig } = require('./config.cjs');
const { deriveFeature, deriveProject } = require('./derive.cjs');
const { checkpointOf, isAudit, isSettled, typeOf } = require('./gates.cjs');
const { fileKeys, fileMatcher, layout, matchGlob, pathKey, samePath, toRel, uxCommand } = require('./paths.cjs');

const DOCS = 'docs/ux-superpowers';
// Where the files that only the plugin writes are kept. Elsewhere these are ordinary names, also for a feature.
const RECORD_GLOBS = ['project', 'features/*']
  .flatMap((owner) => ['decisions', 'evidence', 'findings'].map((folder) => `${DOCS}/${owner}/${folder}/**`));
/** What has to pass before code is written, in order. */
const BEFORE_CODE = ['brief', 'structure', 'design', 'handoff'];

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
  const isFile = fileMatcher(root, absPath);
  const holds = (node) => [node.file, ...contentFiles(node)].some(isFile);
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

/** Which components list which files, and the features. Reading them once is enough for any number of files. */
function readClaims(root) {
  const listsOf = (nodes, slug) => [...nodes.values()].filter(({ kind }) => kind === 'PCMP').map(({ id, scope, data }) => ({
    id, owner: scope === 'feature' ? slug : null, keys: new Set((data.files ?? []).flatMap((file) => fileKeys(root, file))),
  }));
  const features = featureSlugs(root).map((slug) => ({ slug, ...loadFeature(root, slug) }));
  const lists = [...listsOf(loadProject(root).nodes), ...features.flatMap(({ slug, nodes }) => listsOf(nodes, slug))];
  return { lists, features: features.map(({ slug, feature }) => ({ slug, feature })) };
}

/**
 * The components that list the file, else the features whose sources match it. A redesign of an
 * existing component has no component of its own yet, so it is named after the owners. The list of an
 * audit counts only while no other feature claims the file.
 */
function classifyUi({ lists, features }, absPath, rel) {
  const typeOfFeature = new Map(features.map(({ slug, feature }) => [slug, feature?.changeType]));
  const matching = features.filter(({ feature }) => feature?.sources.some((glob) => matchGlob(rel, glob))).map(({ slug }) => slug);
  const redesigns = matching.filter((slug) => typeOfFeature.get(slug) === 'redesign');
  const isMatched = matching.some((slug) => !isAudit(typeOfFeature.get(slug)));
  const listing = lists.filter(({ keys, owner }) =>
    keys.has(pathKey(absPath)) && !(isMatched && isAudit(typeOfFeature.get(owner))));
  const components = new Set(listing.map(({ id }) => id));
  const owners = new Set(listing.map(({ owner }) => owner).filter(Boolean));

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
 * A caller that asks about many files passes one object as `cache`, so that everything is read once.
 */
function classify(root, absPath, cache = {}) {
  const rel = toRel(root, absPath);
  // Outside the root: a glob that starts with `**/` would still match such a path.
  if (isOutside(rel)) return classification('not-ui');
  if (matchGlob(rel, `${DOCS}/**`)) return classifyDocs(root, absPath, rel);

  if (!isUiFile(rel, cache.ui ??= loadConfig(root).config.ui)) return classification('not-ui');
  return classifyUi(cache.claims ??= readClaims(root), absPath, rel);
}

/** What a UI file that nothing claims leads to. Enforcement is the upper limit, in the hooks and in `ux check`. */
const unknownLevel = ({ enforcement, ui }) => (ui.unknown === 'block' ? enforcement : ui.unknown);

/** The status of a feature or of the project. With the same `cache` it is derived once. */
function statusOf(root, owner, cache) {
  const known = (cache.statuses ??= new Map());
  if (!known.has(owner)) known.set(owner, owner === PROJECT ? deriveProject(root) : deriveFeature(root, owner));
  return known.get(owner);
}

/**
 * True when the feature cannot get past `checkpoint` before the project-wide files are approved:
 * something it covers up to there depends on an unapproved shared node, or the handoff needs the
 * architecture.
 */
function waitsForFoundation(root, { feature: slug, changeType }, checkpoint, project) {
  if (isSettled(project.checkpoints.foundation)) return false;
  const { nodes } = loadFeature(root, slug);
  const reached = BEFORE_CODE.slice(0, BEFORE_CODE.indexOf(checkpoint) + 1);
  const isReached = (node) => reached.includes(checkpointOf(node, changeType));
  const needed = new Set([...nodes.values()].filter(isReached).map((node) => node.id));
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

const FOUNDATION = { feature: PROJECT, checkpoint: 'foundation' };
const foundationCommand = (project) => nextCommand(PROJECT, 'foundation', project.checkpoints.foundation.status);

/** In a new product, what comes before the signature of the structure, as in `ux status`. Null when that is not the step now. */
function lookFirst(root, { changeType }, holder, status, project) {
  if (changeType !== 'greenfield' || holder !== 'structure' || status !== 'awaiting-approval') return null;
  return beforeStructure({ root, project: project(), config: loadConfig(root).config })?.text ?? null;
}

function featureIssue(root, slug, project, cache) {
  const feature = statusOf(root, slug, cache);
  const { checkpoints } = feature;
  if (isSettled(checkpoints.handoff)) return null;
  const holder = BEFORE_CODE.find((name) => !isSettled(checkpoints[name]));
  const { status, missing } = checkpoints[holder];
  const look = lookFirst(root, feature, holder, status, project);
  const shared = !look && waitsForFoundation(root, feature, holder, project());
  return {
    feature: slug,
    checkpoint: 'handoff',
    message: `The feature ${slug} is not ready for code: its ${holder} checkpoint is ${status}. ${missing[0]}`,
    next: look ?? (shared ? foundationCommand(project()) : nextCommand(slug, holder, status)),
    waitsAt: shared ? FOUNDATION : { feature: slug, checkpoint: holder },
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
    waitsAt: FOUNDATION,
  };
}

/**
 * What stands in the way of editing a UI file. Anything else has no open issues and costs nothing.
 * `next` is a command, or in a new product without its look a sentence. `waitsAt` names the checkpoint that has to be settled first,
 * which it is about.
 * A caller that asks about many files passes one object as `cache`, as for classify.
 */
function openIssues(root, { kind, features, components }, cache = {}) {
  if (kind !== 'component' && kind !== 'feature') return [];
  const project = () => statusOf(root, PROJECT, cache);
  const issues = features.map((slug) => featureIssue(root, slug, project, cache));
  if (components.length) issues.unshift(projectIssue(components, project));
  return issues.filter(Boolean);
}

module.exports = { classify, isUiFile, openIssues, statusOf, unknownLevel };
