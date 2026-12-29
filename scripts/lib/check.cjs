'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, featureDir, featureSlugs, loadFeature, loadProject } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { checkBaselines } = require('./check-baselines.cjs');
const { uiChanges } = require('./check-claims.cjs');
const { checkRepairs, statusCommand } = require('./check-repairs.cjs');
const { checkUi, uncheckedWarnings } = require('./check-ui.cjs');
const { REPAIRS, checkpointOf, isExceptionInForce } = require('./gates.cjs');
const { isUiFile, statusOf } = require('./mapping.cjs');
const { compareWithBase, docsFolder } = require('./merge-base.cjs');
const { describeUnmatched, fileKeys, globsBehind, matchGlob, namesThrough, unmatchedEntries, uxCommand } = require('./paths.cjs');
const { readFolder } = require('./support.cjs');

const CONFIG_FILE = 'docs/ux-superpowers/config.json';
const RULES_NOTE = 'so this change alters the rules it is judged by. Have it reviewed';

// ---- The project as it is

/** A folder without files is what remains of a removed feature. */
function hasFiles(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).some((entry) => entry.isFile());
}

/** The path keys of the files that the PCMP nodes among `nodes` list, as listed and behind links, each with the IDs of those nodes. */
function componentFiles(root, nodes, scope) {
  const files = new Map();
  for (const node of nodes.values()) {
    if (node.kind !== 'PCMP' || node.scope !== scope) continue;
    for (const file of node.data.files ?? []) {
      for (const key of new Set(fileKeys(root, file))) files.set(key, [...(files.get(key) ?? []), node.id]);
    }
  }
  return files;
}

/** Every definition of each ID that belongs to the level itself: its hash, and whether a checkpoint covers it. */
function definitionsIn({ changeType, nodes, duplicates }, scope) {
  const byId = new Map();
  for (const node of [...nodes.values(), ...[...duplicates.values()].flat()]) {
    if (node.scope !== scope) continue;
    const isCovered = checkpointOf(node, changeType) !== null;
    byId.set(node.id, [...(byId.get(node.id) ?? []), { own: node.own, isCovered }]);
  }
  return byId;
}

/** The features and the project, each read and derived once. `cache` is what openIssues shares with it. */
function readHead(root) {
  const slugs = featureSlugs(root).filter((slug) => hasFiles(featureDir(root, slug)));
  const loaded = new Map(slugs.map((slug) => [slug, loadFeature(root, slug)]));
  const features = new Map([...loaded].map(([slug, { feature, changeType, nodes }]) => [slug, {
    changeType,
    sources: feature?.sources ?? [],
    globs: (feature?.sources ?? []).flatMap((glob) => globsBehind(root, glob)),
    files: componentFiles(root, nodes, 'feature'),
    nodes,
  }]));
  const project = loadProject(root);
  const levels = [[PROJECT, definitionsIn(project, 'project')],
    ...[...loaded].map(([slug, level]) => [slug, definitionsIn(level, 'feature')])];
  const cache = {};
  const isEmergency = (slug) => features.get(slug).changeType === 'emergency';
  const hasException = (slug) => isEmergency(slug)
    && readFolder(root, slug, 'decisions').some(({ data }) => isExceptionInForce(data, Date.now()));
  return {
    cache,
    features,
    hasException,
    // Without the exception of a person, an emergency may do no more than a bug fix.
    isRepair: (slug) => REPAIRS.includes(features.get(slug).changeType) || (isEmergency(slug) && !hasException(slug)),
    shared: componentFiles(root, project.nodes, 'project'),
    definitions: new Map(levels),
    status: (slug) => statusOf(root, slug, cache),
    projectStatus: () => statusOf(root, PROJECT, cache),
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
function ruleWarnings(changed, before, head, { config, errors }, retired) {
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
  // An invalid config gives the defaults, so its list says nothing.
  if (config.enforcement !== 'off' && !errors.length && !config.ui.include.length) {
    warnings.push(`${CONFIG_FILE}: ui.include is empty, so no file counts as UI and no UI file is checked, `
      + 'those in the sources of features included. List the UI files under ui.include');
  }
  return warnings;
}

// ---- The check

/**
 * A function that tells whether a path that git knows is a UI file. Git knows a file only by its place
 * behind links, so an entry of ui.include that starts with a linked folder reaches the files there too. An
 * entry of ui.exclude that does so takes out only what is included through that folder, as in the hook.
 */
function createUiTest(root, ui) {
  const namesOf = namesThrough(root, ui.include);
  return (file) => !ui.exclude.some((glob) => matchGlob(file, glob)) && isUiFile(file, { include: ['**'], exclude: [] })
    && namesOf(file).some((name) => isUiFile(name, ui));
}

/**
 * Judges a change by what differs from the merge base with `base`, so it does not matter which tool
 * made it. The head is read from the files in `root`. `project` is the folder's place in the repository.
 */
function runCheck(root, { base, approvers }) {
  const change = compareWithBase(root, base);
  const { changed, before } = change;
  const settings = loadConfig(root);
  const { config, errors: configErrors } = settings;
  const head = readHead(root);
  const retired = retiredFeatures(before, head);
  const errors = [
    ...configErrors.map((error) => `${error}. Repair it, then run: ${statusCommand()}`),
    ...checkRecords(changed, before, retired),
    ...checkFiles(head),
  ];
  const warnings = ruleWarnings(changed, before, head, settings, retired);
  const report = (level, message) => {
    if (level !== 'off') (level === 'block' ? errors : warnings).push(message);
  };

  if (config.enforcement !== 'off') {
    if (config.approvals.releaseAssurance === 'external-verified' && !approvers.some((name) => name.trim())) {
      errors.push(`${CONFIG_FILE}: releaseAssurance is external-verified, but no approving reviewer was given. `
        + `Get the change approved, then run: ${uxCommand('check --base <ref> --approvers <names>')}`);
    }
    const isUi = createUiTest(root, config.ui);
    const ui = uiChanges(root, changed, head, isUi);
    checkUi(root, ui, change, head, config, report);
    warnings.push(...unmatchedEntries(root, config.ui.include, () => change.files)
      .map((entry) => `${CONFIG_FILE}: ${describeUnmatched(entry)}`));
    warnings.push(...uncheckedWarnings(root, change, head, isUi));
    // Without a list of UI files, what a contract lists has to do.
    const pictures = checkBaselines(root, change, head, config.ui.include.length ? isUi : () => true);
    errors.push(...checkRepairs(change, ui, head, retired), ...pictures.errors);
    warnings.push(...pictures.warnings);
  }
  return {
    ok: !errors.length, errors: [...new Set(errors)], warnings: [...new Set(warnings)], project: change.prefix,
  };
}

module.exports = { runCheck };
