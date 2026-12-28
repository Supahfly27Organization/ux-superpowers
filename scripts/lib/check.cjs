'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, featureDir, featureSlugs, hashProjectFile, loadFeature, loadProject } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { deriveFeature, deriveProject } = require('./derive.cjs');
const { CHECKPOINTS, DESIGNED, REPAIRS } = require('./gates.cjs');
const { openIssues } = require('./mapping.cjs');
const { compareWithBase, docsFolder } = require('./merge-base.cjs');
const { matchGlob, pathKey, uxCommand } = require('./paths.cjs');
const { readRecords } = require('./records.cjs');
const evidenceSchema = require('../../schemas/evidence.schema.json');

const DOCS = 'docs/ux-superpowers';
const CONFIG_FILE = `${DOCS}/config.json`;
const RULES_NOTE = 'so this change alters the rules it is judged by. Have it reviewed';
const SETTLED = ['passed', 'waived', 'not-applicable'];
const VERIFIED_CHECKS = CHECKPOINTS.verified.needs.map((need) => need.name).filter(Boolean);

const statusCommand = (owner) => uxCommand(owner ? `status ${owner}` : 'status');
const once = (load) => {
  const known = new Map();
  return (key) => {
    if (!known.has(key)) known.set(key, load(key));
    return known.get(key);
  };
};

// ---- The project as it is

/** A folder without files is what remains of a removed feature. */
function hasFiles(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).some((entry) => entry.isFile());
}

/** The files that the PCMP nodes among `nodes` list, each with the IDs of those nodes. */
function componentFiles(root, nodes, scope) {
  const files = new Map();
  for (const node of nodes.values()) {
    if (node.kind !== 'PCMP' || node.scope !== scope) continue;
    for (const file of node.data.files ?? []) {
      const key = pathKey(path.join(root, file));
      files.set(key, [...(files.get(key) ?? []), node.id]);
    }
  }
  return files;
}

/** The features and the project, each read and derived once. */
function readHead(root) {
  const slugs = featureSlugs(root).filter((slug) => hasFiles(featureDir(root, slug)));
  const loaded = new Map(slugs.map((slug) => [slug, loadFeature(root, slug)]));
  const features = new Map([...loaded].map(([slug, { feature, nodes }]) => [slug, {
    changeType: feature?.changeType ?? 'unknown',
    sources: feature?.sources ?? [],
    files: componentFiles(root, nodes, 'feature'),
    nodes,
  }]));
  const project = loadProject(root);
  const hashes = [project, ...loaded.values()].flatMap(({ nodes }) => [...nodes.values()]);
  return {
    features,
    shared: componentFiles(root, project.nodes, 'project'),
    nodes: new Set(hashes.map(({ id, own }) => `${id} ${own}`)),
    status: once((slug) => deriveFeature(root, slug)),
    projectStatus: once(() => deriveProject(root)),
  };
}

// ---- Records, artifacts and the rules

/** Features that existed before and have no file left. Removing a whole feature retires it. */
const retiredFeatures = (before, head) => [...before.features.keys()].filter((slug) => !head.features.has(slug));

/** A record that was valid at the merge base stays as it was, unless its whole feature goes. */
function checkRecords(changed, before, retired) {
  const isRetired = (file) => retired.some((slug) => file.startsWith(`${docsFolder(slug)}/`));
  return changed
    .filter(({ path: file, status }) => status !== 'A' && before.records.has(file) && !isRetired(file))
    .map(({ path: file }) => `${file}: records are never changed or removed. Restore the file with git and record `
      + `a new decision, evidence or finding instead. Next: ${statusCommand()}`);
}

/** Whatever derive cannot read. Project files are loaded with every feature, so messages repeat. */
function checkFiles(head) {
  return [head.projectStatus(), ...[...head.features.keys()].map(head.status)]
    .flatMap(({ invalid }) => invalid)
    .map(({ file, message }) => `${file}: ${message}. Repair it, then run: ${statusCommand()}`);
}

/** What the change does to the rules that judge it. These warnings hold in every enforcement mode. */
function ruleWarnings(changed, before, head, config, retired) {
  const warnings = [];
  if (changed.some(({ path: file }) => file === CONFIG_FILE)) {
    warnings.push(`${CONFIG_FILE}: the configuration changed, ${RULES_NOTE}`);
  }
  for (const [slug, old] of before.features) {
    const now = head.features.get(slug);
    if (!old || !now) continue;
    const names = ['changeType', 'sources'].filter((name) => JSON.stringify(old[name]) !== JSON.stringify(now[name]));
    if (names.length) warnings.push(`${docsFolder(slug)}/feature.json: ${names.join(' and ')} changed, ${RULES_NOTE}`);
  }
  for (const slug of retired) {
    warnings.push(`${docsFolder(slug)}: the feature ${slug} is retired: its folder, records included, was removed`);
  }
  if (config.enforcement !== 'off' && !config.ui.include.length) {
    warnings.push(`${CONFIG_FILE}: ui.include is empty, so no file counts as UI and no UI file is checked, `
      + 'those in the sources of features included. List the UI files under ui.include');
  }
  return warnings;
}

// ---- UI files

/** Every changed UI file with the features that claim it, by their sources or by a component. */
function uiChanges(root, changed, head, { ui }) {
  const isUi = (file) => !matchGlob(file, `${DOCS}/**`)
    && ui.include.some((glob) => matchGlob(file, glob)) && !ui.exclude.some((glob) => matchGlob(file, glob));
  return changed.filter(({ path: file }) => isUi(file)).map(({ path: file, status }) => {
    const key = pathKey(path.join(root, file));
    const claims = [...head.features]
      .filter(([, { sources, files }]) => files.has(key) || sources.some((glob) => matchGlob(file, glob)))
      .map(([slug]) => slug);
    return { file, status, key, claims, components: head.shared.get(key) ?? [] };
  });
}

/** An audit changes nothing, so it does not speak for a file. */
const speakers = ({ claims }, head) => claims.filter((slug) => head.features.get(slug).changeType !== 'audit');

/** What keeps a feature from releasing its code: the code gate, or else the verification. */
function featureIssue(root, slug, head) {
  const derived = { featureStatus: head.status, projectStatus: head.projectStatus };
  const [before] = openIssues(root, { kind: 'feature', features: [slug], components: [] }, derived);
  if (before) return before;
  const { status, missing } = head.status(slug).checkpoints.verified;
  if (SETTLED.includes(status)) return null;
  const message = `The feature ${slug} is not verified: its verified checkpoint is ${status}. ${missing[0]}`;
  return { message, next: statusCommand(slug) };
}

/** The files that current, passing evidence of the verification names. */
function verifiedFiles(root, slug, head) {
  const { records } = readRecords(path.join(featureDir(root, slug), 'evidence'), evidenceSchema);
  const evidence = records.map(({ data }) => data).filter((data) => VERIFIED_CHECKS.includes(data.check));
  const { nodes } = head.features.get(slug);
  const hashOf = once((file) => hashProjectFile(root, file));
  const isCurrent = (record) => Object.entries(record.covers).every(([id, own]) => nodes.get(id)?.own === own)
    && Object.entries(record.sources).every(([file, hash]) => hashOf(file) === hash);
  const isFailedSince = (record) => evidence.some((other) => other.check === record.check && other.verdict !== 'pass'
    && !(Date.parse(other.at) < Date.parse(record.at)));
  return new Set(evidence
    .filter((record) => record.verdict === 'pass' && !isFailedSince(record) && isCurrent(record))
    .flatMap((record) => Object.keys(record.sources))
    .map((file) => pathKey(path.join(root, file))));
}

/** True when the content of the file has been checked, or a person has let the verification pass. */
function isCovered(item, head, filesOf) {
  const claims = speakers(item, head);
  if (claims.some((slug) => head.status(slug).checkpoints.verified.status === 'waived')) return true;
  // A shared component belongs to no feature, so the evidence of any of them counts.
  const witnesses = item.components.length ? [...head.features.keys()] : claims;
  return witnesses.some((slug) => filesOf(slug).has(item.key));
}

function uncoveredMessage({ file }, slug) {
  const command = `evidence ${slug ?? '<feature>'} engineering-tests --verdict <verdict> --source "${file}" --by <role>:<agent-id>`;
  return `${file}: changed but not covered by the verification: no current, passing evidence names it. `
    + `Next: ${uxCommand(command)}`;
}

function unknownMessage(file) {
  return `${file}: this UI file belongs to no feature. Add it to the sources in a feature.json, or create the feature. `
    + `Next: ${uxCommand('feature <slug> --title <title> --type <type>')}`;
}

/** Judges each changed UI file. `report(level, message)` files the finding as an error or a warning. */
function checkUi(root, ui, head, config, report) {
  const issueOf = once((slug) => featureIssue(root, slug, head));
  const filesOf = once((slug) => verifiedFiles(root, slug, head));
  // ui.unknown never goes beyond enforcement, as in the hooks.
  const unknownLevel = config.ui.unknown === 'block' ? config.enforcement : config.ui.unknown;
  for (const item of ui) {
    const { file, status, claims, components } = item;
    if (!components.length && !speakers(item, head).length) {
      // Deleting a file that nothing claims leaves no unknown UI behind.
      if (status !== 'D') report(unknownLevel, unknownMessage(file));
      continue;
    }
    const issues = claims.map(issueOf).filter(Boolean);
    if (components.length) {
      const derived = { projectStatus: head.projectStatus };
      issues.push(...openIssues(root, { kind: 'component', features: [], components }, derived));
    }
    for (const { message, next } of issues) report(config.enforcement, `${file}: ${message}. Next: ${next}`);
    if (!issues.length && status !== 'D' && !isCovered(item, head, filesOf)) {
      report(config.enforcement, uncoveredMessage(item, speakers(item, head)[0]));
    }
  }
}

// ---- Bug fixes and refactors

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

// ---- The check

/**
 * Judges a change by what differs from the merge base with `base`, so it does not matter which tool
 * made it. The head is read from the files in `root`. `project` is the folder's place in the repository.
 */
function runCheck(root, { base, approvers }) {
  const change = compareWithBase(root, base);
  const { changed, before } = change;
  const { config, errors: configErrors } = loadConfig(root);
  const head = readHead(root);
  const retired = retiredFeatures(before, head);
  const errors = [
    ...configErrors.map((error) => `${error}. Repair it, then run: ${statusCommand()}`),
    ...checkRecords(changed, before, retired),
    ...checkFiles(head),
  ];
  const warnings = ruleWarnings(changed, before, head, config, retired);
  const report = (level, message) => {
    if (level !== 'off') (level === 'block' ? errors : warnings).push(message);
  };

  if (config.enforcement !== 'off') {
    if (config.approvals.releaseAssurance === 'external-verified' && !approvers.some((name) => name.trim())) {
      errors.push(`${CONFIG_FILE}: releaseAssurance is external-verified, but no approving reviewer was given. `
        + `Get the change approved, then run: ${uxCommand('check --base <ref> --approvers <names>')}`);
    }
    const ui = uiChanges(root, changed, head, config);
    checkUi(root, ui, head, config, report);
    errors.push(...checkRepairs(change, ui, head, retired));
  }
  return {
    ok: !errors.length, errors: [...new Set(errors)], warnings: [...new Set(warnings)], project: change.prefix,
  };
}

/** `ux check`. --approvers takes names in separate arguments or separated by commas or spaces. */
function checkCommand({ root, options: { base, approvers = [] } }) {
  const names = approvers.flatMap((text) => text.split(/[\s,]+/));
  const { ok, errors, warnings, project } = runCheck(root, { base, approvers: names });
  const lines = [
    `Checked the project in ${project || 'the repository root'}`,
    ...errors.map((text) => `Error: ${text}`),
    ...warnings.map((text) => `Warning: ${text}`),
  ];
  return { lines, exitCode: ok ? 0 : 1 };
}

module.exports = { runCheck, checkCommand };
