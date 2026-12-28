'use strict';

const { PROJECT, loadFeature } = require('../lib/artifacts.cjs');
const { loadConfig } = require('../lib/config.cjs');
const { deriveFeature, deriveProject } = require('../lib/derive.cjs');
const { featureNames } = require('../lib/events.cjs');
const { EVIDENCE_COVERS } = require('../lib/gates.cjs');
const { uxCommand } = require('../lib/paths.cjs');
const { NAMES, pendingRequests } = require('../lib/requests.cjs');
const { beyondSignature, bullets, isOpenToAgents, misuse } = require('../lib/support.cjs');

const SETTLED = ['passed', 'waived', 'not-applicable'];

/** One sentence with the next thing to do for a feature or the project. `project` is the status of the project. */
function nextStep(root, status, project, pending) {
  const owner = status.feature;
  const open = Object.keys(status.checkpoints).find((name) => !SETTLED.includes(status.checkpoints[name].status));
  const evidence = (check) => uxCommand(`evidence ${owner} ${check} --verdict <verdict> --by <role>:<agent-id>`);
  if (!open) return status.owed.length ? `run ${status.owed[0]}, then ${evidence(status.owed[0])}` : 'nothing is open';

  const requests = pending.filter(({ feature, checkpoint }) => feature === owner && checkpoint === open);
  if (requests.length) {
    const typed = requests.map(({ code, kind }) => `/ux-superpowers:approve ${code} (${NAMES[kind]})`);
    return `a person decides by typing ${typed.join(' or ')}`;
  }

  const { status: state, missing } = status.checkpoints[open];
  const rest = beyondSignature(missing);
  if (state !== 'rejected' && !rest.length) {
    return uxCommand(isOpenToAgents(root, open) ? `approve ${owner} ${open} --by <role>` : `request ${owner} ${open}`);
  }
  if (owner !== PROJECT && !SETTLED.includes(project.checkpoints.foundation.status)) {
    const shared = Object.keys(project.nodes).filter((id) => project.nodes[id] !== 'approved');
    const isShared = (text) => ['project foundation', ...shared].some((name) => text.includes(name));
    if (rest.some(isShared)) return nextStep(root, project, project, pending);
  }
  const check = Object.keys(EVIDENCE_COVERS).find((name) => rest[0]?.includes(`${name} evidence`));
  if (check) return `run ${check}, then ${evidence(check)}`;
  return `settle the points above, then ${uxCommand(`status ${owner}`)}`;
}

function describeStatus(root, status, project, pending) {
  const isProject = status.feature === PROJECT;
  const title = isProject ? '' : loadFeature(root, status.feature).feature?.title ?? '';
  const lines = [isProject ? 'Project' : `${status.feature} (${status.changeType})${title && `: ${title}`}`];
  for (const [name, { status: state, missing }] of Object.entries(status.checkpoints)) {
    lines.push(`  ${name.padEnd(10)} ${state}`);
    // A blocked checkpoint waits for the one above it, so its own list can wait too.
    if (state !== 'blocked') lines.push(...bullets(missing, '    '));
  }
  const shown = lines.join('\n');
  const repair = status.invalid.map(({ file, message }) => `${file}: ${message}`).filter((text) => !shown.includes(text));
  if (repair.length) lines.push('Files to repair:', ...bullets(repair));
  if (status.problems.length) lines.push('Problems:', ...bullets(status.problems));
  if (status.owed.length) lines.push(`Owed while the exception holds: ${status.owed.join(', ')}`);
  return [...lines, `Next: ${nextStep(root, status, project, pending)}`];
}

function summarize(root, status, project, pending) {
  const states = Object.entries(status.checkpoints).map(([name, { status: state }]) => `${name} ${state}`);
  const name = status.feature === PROJECT ? 'Project' : `${status.feature} (${status.changeType})`;
  return [`${name}: ${states.join(', ')}`, `  Next: ${nextStep(root, status, project, pending)}`];
}

function describeUiSetting(root) {
  const { config, errors } = loadConfig(root);
  if (errors.length || config.ui.include.length) return [];
  return ['ui.include in docs/ux-superpowers/config.json is empty, so no file counts as UI and no edit is checked.', ''];
}

function showStatus({ root, args: [owner], options: { json } }) {
  const names = featureNames(root);
  if (owner !== undefined && owner !== PROJECT && !names.includes(owner)) {
    throw misuse(`There is no feature "${owner}". Use one of: ${[PROJECT, ...names].join(', ')}`);
  }
  const project = deriveProject(root);
  if (owner !== undefined) {
    const status = owner === PROJECT ? project : deriveFeature(root, owner);
    if (json) return [JSON.stringify(status, null, 2)];
    return [...describeUiSetting(root), ...describeStatus(root, status, project, pendingRequests(root))];
  }
  const features = names.map((name) => deriveFeature(root, name));
  if (json) return [JSON.stringify({ project, features }, null, 2)];
  const pending = pendingRequests(root);
  const lines = [project, ...features].flatMap((status) => summarize(root, status, project, pending));
  if (!features.length) {
    lines.push(`There are no features yet. Create one: ${uxCommand('feature <slug> --title <title> --type <type>')}`);
  }
  return [...describeUiSetting(root), ...lines, `Details: ${uxCommand('status <feature>')}`];
}

module.exports = { showStatus };
