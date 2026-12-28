'use strict';

const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { PROJECT, featureDir, loadFeature, loadProject } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { deriveFeature, deriveProject } = require('./derive.cjs');
const { featureNames } = require('./events.cjs');
const { DESIGNED } = require('./gates.cjs');
const { classify, openIssues } = require('./mapping.cjs');
const { layout, matchGlob, samePath, uxCommand } = require('./paths.cjs');
const { readRecords } = require('./records.cjs');
const { misuse } = require('./requests.cjs');
const decisionSchema = require('../../schemas/decision.schema.json');

const DOCS = 'docs/ux-superpowers';
const CONFIG_FILE = `${DOCS}/config.json`;
const REPAIRS = ['bugfix', 'refactor'];
const UI_KINDS = ['component', 'feature', 'unknown-ui'];
const SETTLED = ['passed', 'waived', 'not-applicable'];

const statusCommand = (owner) => uxCommand(owner ? `status ${owner}` : 'status');
const docsFolder = (owner) => (owner === PROJECT ? `${DOCS}/project` : `${DOCS}/features/${owner}`);

/** Records are added and never touched again. Dot files are not records. */
function checkRecords(root, changed) {
  return changed
    .filter(({ path: file, status }) => status !== 'A' && !path.posix.basename(file).startsWith('.')
      && classify(root, path.join(root, file)).kind === 'record')
    .map(({ path: file }) => `${file}: records are never changed or removed. Restore the file with git and record `
      + `a new decision, evidence or finding instead. Next: ${statusCommand()}`);
}

/** Whatever derive cannot read. Project files are loaded with every feature, so messages repeat. */
function checkFiles(statuses) {
  return statuses.flatMap(({ invalid }) => invalid)
    .map(({ file, message }) => `${file}: ${message}. Repair it, then run: ${statusCommand()}`);
}

// ---- UI files

/** Every changed UI file with the features that claim it, by their sources or by a component. */
function uiChanges(root, changed, features) {
  return changed.flatMap(({ path: file, status }) => {
    const found = classify(root, path.join(root, file));
    if (!UI_KINDS.includes(found.kind)) return [];
    const bySources = [...features].filter(([, { sources }]) => sources.some((glob) => matchGlob(file, glob)));
    const claims = [...new Set([...found.features, ...bySources.map(([slug]) => slug)])];
    return [{ file, status, found, claims }];
  });
}

/** What keeps the features of one UI file from being released: the code gate, then the verification. */
function openCheckpoints(root, found, statuses) {
  const before = openIssues(root, found);
  const unverified = found.features
    .filter((slug) => !before.some((issue) => issue.feature === slug))
    .flatMap((slug) => {
      const { status, missing } = statuses.get(slug).checkpoints.verified;
      if (SETTLED.includes(status)) return [];
      const message = `The feature ${slug} is not verified: its verified checkpoint is ${status}. ${missing[0]}`;
      return [{ message, next: statusCommand(slug) }];
    });
  return [...before, ...unverified];
}

/** An audit changes nothing, so its sources do not make a file known. */
const isUnknown = ({ found }, features) => found.kind === 'unknown-ui'
  || (found.kind === 'feature' && found.features.every((slug) => features.get(slug).changeType === 'audit'));

function unknownMessage(file) {
  return `${file}: this UI file belongs to no feature. Add it to the sources in a feature.json, or create the feature. `
    + `Next: ${uxCommand('feature <slug> --title <title> --type <type>')}`;
}

// ---- Bug fixes and refactors

/**
 * The repairs that this change is part of: those whose folder it touches, and those that alone claim
 * one of its UI files. A finished repair elsewhere in the project says nothing about this change.
 */
function repairsOf(changed, ui, features) {
  const isRepair = (slug) => REPAIRS.includes(features.get(slug).changeType);
  const isDesigned = (slug) => DESIGNED.includes(features.get(slug).changeType);
  const touched = [...features.keys()].filter((slug) =>
    changed.some(({ path: file }) => matchGlob(file, `${docsFolder(slug)}/**`)));
  const alone = ui.filter(({ claims }) => !claims.some(isDesigned)).flatMap(({ claims }) => claims);
  return { repairs: [...new Set([...touched, ...alone])].filter(isRepair).sort(), designed: touched.filter(isDesigned) };
}

/** The nodes of each level that someone once approved, and the files that hold its nodes now. */
function approvedContent(root, slugs) {
  return [PROJECT, ...slugs].map((owner) => {
    const isProject = owner === PROJECT;
    const base = isProject ? layout(root).project : featureDir(root, owner);
    const approved = new Set(readRecords(path.join(base, 'decisions'), decisionSchema).records
      .filter(({ data }) => data.decision === 'approve')
      .flatMap(({ data }) => Object.keys(data.covers)));
    const { nodes } = isProject ? loadProject(root) : loadFeature(root, owner);
    const own = [...nodes.values()].filter((node) => node.scope === (isProject ? 'project' : 'feature'));
    const files = own.filter((node) => approved.has(node.id))
      .flatMap((node) => [node.file, ...(node.kind === 'PROTO' ? node.data.files ?? [] : [])]);
    return { owner, files, isMissingNodes: [...approved].some((id) => !nodes.has(id)) };
  });
}

/** True when the file holds an approved node, or may have held one that is gone now. */
function isApprovedArtifact(root, file, content) {
  return content.some(({ owner, files, isMissingNodes }) =>
    files.some((held) => samePath(path.resolve(root, held), path.join(root, file)))
      || (isMissingNodes && matchGlob(file, `${docsFolder(owner)}/**`)));
}

function checkRepairs(root, changed, ui, features) {
  const { repairs, designed } = repairsOf(changed, ui, features);
  if (!repairs.length) return [];
  const slug = repairs[0];
  const message = (file, what) => `${file}: the ${features.get(slug).changeType} "${slug}" ${what}. Set changeType in `
    + `${docsFolder(slug)}/feature.json to feature or redesign. Next: ${statusCommand(slug)}`;

  // A file that designed work of the same change claims is that work's file.
  const added = ui.filter(({ status, claims }) => status === 'A' && !claims.some((name) => designed.includes(name)))
    .map(({ file }) => message(file, 'adds a UI file'));

  const content = approvedContent(root, [...features.keys()]);
  const edited = changed
    .filter(({ path: file, status }) => status !== 'A' && isApprovedArtifact(root, file, content))
    .map(({ path: file }) => message(file, 'edits an approved artifact'));
  return [...added, ...edited];
}

// ---- The check

/**
 * Judges a change by its diff, so it does not matter which tool made it. `changed` holds paths
 * relative to the root with the status A, M or D. The content is read from the files in `root`.
 */
function runCheck(root, { changed, approvers }) {
  const { config, errors: configErrors } = loadConfig(root);
  const slugs = featureNames(root);
  const statuses = new Map(slugs.map((slug) => [slug, deriveFeature(root, slug)]));
  const errors = [
    ...configErrors.map((error) => `${error}. Repair it, then run: ${statusCommand()}`),
    ...checkRecords(root, changed),
    ...checkFiles([deriveProject(root), ...statuses.values()]),
  ];
  const warnings = [];
  const report = (level, message) => {
    if (level !== 'off') (level === 'block' ? errors : warnings).push(message);
  };

  if (config.enforcement !== 'off') {
    if (config.approvals.releaseAssurance === 'external-verified' && !approvers.some((name) => name.trim())) {
      errors.push(`${CONFIG_FILE}: releaseAssurance is external-verified, but no approving reviewer was given. `
        + `Get the change approved, then run: ${uxCommand('check --base <ref> --approvers <names>')}`);
    }
    const features = new Map(slugs.map((slug) => {
      const { feature } = loadFeature(root, slug);
      return [slug, { sources: feature?.sources ?? [], changeType: feature?.changeType ?? 'unknown' }];
    }));
    const ui = uiChanges(root, changed, features);
    for (const item of ui) {
      if (isUnknown(item, features)) report(config.ui.unknown, unknownMessage(item.file));
      for (const { message, next } of openCheckpoints(root, item.found, statuses)) {
        report(config.enforcement, `${item.file}: ${message}. Next: ${next}`);
      }
    }
    errors.push(...checkRepairs(root, changed, ui, features));
  }
  return { ok: !errors.length, errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

// ---- The command

/** What the commits since the merge base with `base` changed below the root. */
function changesSince(root, base) {
  if (base.startsWith('-')) throw misuse(`--base "${base}" may not start with "-"`);
  const git = (...args) => execFileSync('git', args, {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024,
  });
  const fail = (why) => misuse(`${why}\nIn CI, check out with fetch-depth: 0. Next: ${uxCommand('check --base <ref>')}`);
  const reason = (error) => String(error.stderr || error.message).trim().split('\n')[0];

  let shallow;
  try {
    shallow = git('rev-parse', '--is-shallow-repository').trim() === 'true';
  } catch (error) {
    throw fail(`git cannot read a repository in ${root}: ${reason(error)}`);
  }
  if (shallow) throw fail('This is a shallow clone, so the changes of the branch cannot be told apart.');

  let output;
  try {
    output = git('diff', '--name-status', '--no-renames', '--relative', '-z', `${base}...HEAD`, '--');
  } catch (error) {
    throw fail(`git cannot compare "${base}" with HEAD: ${reason(error)}`);
  }
  // -z gives a status, a path, a status, a path and an empty rest.
  const fields = output.split('\0');
  return Array.from({ length: Math.floor(fields.length / 2) }, (_, i) =>
    ({ status: fields[2 * i], path: fields[2 * i + 1] }));
}

/** `ux check`. --approvers takes names in separate arguments or separated by commas or spaces. */
function checkCommand({ root, options: { base, approvers = [] } }) {
  const names = approvers.flatMap((text) => text.split(/[\s,]+/));
  const { ok, errors, warnings } = runCheck(root, { changed: changesSince(root, base), approvers: names });
  const lines = [...errors.map((text) => `Error: ${text}`), ...warnings.map((text) => `Warning: ${text}`)];
  return { lines, exitCode: ok ? 0 : 1 };
}

module.exports = { runCheck, checkCommand };
