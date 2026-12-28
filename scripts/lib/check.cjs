'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, featureDir, featureSlugs, loadFeature, loadProject } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { deriveFeature, deriveProject } = require('./derive.cjs');
const { SETTLED, checkRepairs, statusCommand } = require('./check-repairs.cjs');
const { checkUi, uiChanges, uncheckedWarnings } = require('./check-ui.cjs');
const { compareWithBase, docsFolder } = require('./merge-base.cjs');
const { pathKey, uxCommand } = require('./paths.cjs');

const CONFIG_FILE = 'docs/ux-superpowers/config.json';
const RULES_NOTE = 'so this change alters the rules it is judged by. Have it reviewed';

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

/** The hashes of every definition of each ID that belongs to the level itself. */
function definitionsIn({ nodes, duplicates }, scope) {
  const byId = new Map();
  for (const node of [...nodes.values(), ...[...duplicates.values()].flat()]) {
    if (node.scope === scope) byId.set(node.id, [...(byId.get(node.id) ?? []), node.own]);
  }
  return byId;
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
  const levels = [[PROJECT, definitionsIn(project, 'project')],
    ...[...loaded].map(([slug, level]) => [slug, definitionsIn(level, 'feature')])];
  return {
    features,
    shared: componentFiles(root, project.nodes, 'project'),
    definitions: new Map(levels),
    anywhere: new Set(levels.flatMap(([, byId]) => [...byId].flatMap(([id, owns]) => owns.map((own) => `${id} ${own}`)))),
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
    if (!old.changeType || !now) continue;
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
    checkUi(root, ui, change, head, config, report);
    warnings.push(...uncheckedWarnings(root, change, head, config));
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
