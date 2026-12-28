'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, featureSlugs, loadFeature, loadProject } = require('../lib/artifacts.cjs');
const { deriveFeature, deriveProject } = require('../lib/derive.cjs');
const { readEvents } = require('../lib/events.cjs');
const { checkpointOf } = require('../lib/gates.cjs');
const { canonicalJson, sha256 } = require('../lib/hash.cjs');
const { classify, openIssues } = require('../lib/mapping.cjs');
const { layout, matchGlob, samePath, toRel, uxCommand } = require('../lib/paths.cjs');
const { takeTurn } = require('../lib/session.cjs');
const {
  ASK_TO_REMOVE, addContext, describeUnverified, holdsFile, listOf, nameOf, ownersOf, placeOf, quote, recordFolder, safeOwner,
  unverified,
} = require('./shared.cjs');
const { findRelease, startsApproval } = require('./shell.cjs');

const SHELLS = ['Bash', 'PowerShell'];
const MAX_ISSUES = 3;
/** The settings that decide what these hooks check and who may approve. */
const GUARDING = ['enforcement', 'ui', 'approvals'];
/** Looking through a very long log stops here, well before the time limit of the hook. */
const SEARCH_MS = 4000;

const note = (text) => addContext('PreToolUse', text);
const deny = (permissionDecisionReason) => ({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason },
});

// ---- Protected files

/** The command that writes the kind of record that this file is. */
function recordCommand(root, rel) {
  const { owner } = placeOf(root, rel);
  const name = safeOwner(owner) ?? '<feature>';
  const commands = {
    decisions: owner === PROJECT ? 'request project foundation' : `request ${name} <checkpoint>`,
    evidence: `evidence ${name} <check> --verdict <verdict> --by <role>:<agent-id>`,
    findings: `finding ${name} --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>`,
  };
  return uxCommand(commands[recordFolder(root, rel)]);
}

/** Why nobody may edit this file by hand, or null. */
function findProtection({ root, file }) {
  const rel = toRel(root, file);
  if (matchGlob(rel, '.ux-superpowers/**')) {
    return `${quote(rel)} belongs to the local state of UX Superpowers, which only the ux command line and the hooks write: `
      + `open requests decide what a code approves.\nNext: ${uxCommand('status')}`;
  }
  if (classify(root, file).kind !== 'record') return null;
  return `${quote(rel)} is in a folder for records, which only the ux command line and typed approvals write. `
    + `${ASK_TO_REMOVE}\nTo record something: ${recordCommand(root, rel)}`;
}

// ---- The config

/** The content that the edit leads to, or null when that cannot be told. */
function contentAfter(before, { content, old_string: from, new_string: to, replace_all: all }) {
  if (typeof content === 'string') return content;
  if (typeof from !== 'string' || typeof to !== 'string') return null;
  const text = before.replaceAll('\r\n', '\n');
  return all ? text.replaceAll(from, () => to) : text.replace(from, () => to);
}

function parse(text) {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

/** A note about an edit that changes what is guarded, or null. */
function describeConfigEdit(file, input) {
  const text = fs.readFileSync(file, 'utf8');
  const [before, after] = [text, contentAfter(text, input) ?? ''].map(parse);
  const tell = 'Tell the user about it.';
  if (!after) return `After this edit the UX Superpowers config cannot be read, and then no edit is checked. ${tell}`;
  const changed = GUARDING.filter((name) => canonicalJson(before?.[name]) !== canonicalJson(after[name]));
  if (!changed.length) return null;
  return `This edit changes ${changed.join(', ')} in the UX Superpowers config, which decides what is checked and who approves. ${tell}`;
}

// ---- Artifacts and UI files

/** What a change of an approved file reopens: its own approved nodes, and the approved ones that use them. */
function describeReopening(root, owner, file, rel) {
  // Shared nodes are used in every feature.
  const owners = owner === PROJECT ? [PROJECT, ...featureSlugs(root)] : [owner];
  const approved = owners.flatMap((name) => {
    const isProject = name === PROJECT;
    const { nodes } = isProject ? loadProject(root) : loadFeature(root, name);
    const status = isProject ? deriveProject(root) : deriveFeature(root, name);
    return [...nodes.values()]
      .filter((node) => (node.scope === 'project') === isProject && status.nodes[node.id] === 'approved')
      .map((node) => ({ ...node, checkpoint: `${checkpointOf(node)} of ${nameOf(name)}` }));
  });
  const held = approved.filter((node) => holdsFile(root, node, file));
  const ids = new Set(held.map(({ id }) => id));
  const users = approved.filter((node) => !ids.has(node.id) && node.deps.some((id) => ids.has(id)));
  const checkpoints = [...new Set(held.map(({ checkpoint }) => checkpoint))];
  const direct = users.length
    ? ` These use them and need a new check too: ${listOf(users.map(({ id, checkpoint }) => `${id} (${checkpoint})`))}.`
    : '';
  return `${quote(rel)} holds approved content. Whatever changes in ${listOf([...ids])} loses its approval, `
    + `which reopens ${listOf(checkpoints)} and what comes after it.${direct}`;
}

/** Artifact files that cannot be read, so that nobody knows which UI files they claim. */
function unreadableArtifacts(root) {
  const loaded = [loadProject(root), ...featureSlugs(root).map((name) => loadFeature(root, name, { withProject: false }))];
  return [...new Set(loaded.flatMap(({ feature, nodes, invalid }) => {
    const read = new Set([...nodes.values()].map((node) => node.file));
    return invalid.map(({ file }) => file)
      .filter((file) => file.endsWith('.json') && !read.has(file) && !(feature && file.endsWith('/feature.json')));
  }))];
}

function describeUnknown(root, config, rel) {
  const damaged = unreadableArtifacts(root);
  if (damaged.length) {
    const text = `${quote(rel)} counts as UI. Which feature claims it is not known, because these files cannot be read: `
      + `${listOf(damaged.map((file) => quote(file)))}. Repair them first.\nNext: ${uxCommand('status')}`;
    return { mode: config.ui.unknown === 'off' ? 'off' : 'warn', text };
  }
  return {
    // Enforcement is the upper limit: in warn mode only protected files are denied.
    mode: config.ui.unknown === 'block' ? config.enforcement : config.ui.unknown,
    text: `${quote(rel)} counts as UI, but no feature or component claims it, audits aside. Add it to "sources" in the feature.json of `
      + `the feature it belongs to, or create one.\nNext: ${uxCommand('feature <slug> --title <title> --type <type>')}`,
  };
}

/** True when only audits claim the UI file. An audit approves nothing, so it says nothing about an edit. */
function isOnlyAudited(root, { features, components }) {
  const isAudit = (name) => loadFeature(root, name, { withProject: false }).feature?.changeType === 'audit';
  if (!features.length || !features.every(isAudit)) return false;
  const { nodes } = loadProject(root);
  return !components.some((id) => nodes.has(id));
}

/** Why a UI file should not be edited yet, as {mode, text}, or null. */
function findProblem(root, config, found, rel) {
  if (!['unknown-ui', 'component', 'feature'].includes(found.kind)) return null;
  if (found.kind === 'unknown-ui' || isOnlyAudited(root, found)) return describeUnknown(root, config, rel);
  const issues = openIssues(root, found);
  if (!issues.length) return null;
  const texts = issues.slice(0, MAX_ISSUES).map(({ feature, message, next }) =>
    `${quote(message, 400)}\nNext: ${safeOwner(feature) ? next : uxCommand('status')}`);
  if (issues.length > MAX_ISSUES) texts.push(`And ${issues.length - MAX_ISSUES} more.`);
  // The denial would ask for a repair that the rule for records denies.
  const isStray = ({ file }) => recordFolder(root, file);
  if (issues.some(({ feature }) => (feature === PROJECT ? deriveProject(root) : deriveFeature(root, feature)).invalid.some(isStray))) {
    texts.push(ASK_TO_REMOVE);
  }
  return { mode: config.enforcement, text: `${quote(rel)}: ${texts.join('\n')}` };
}

function checkFile({ session_id: session, tool_input: input }, { root, config, configErrors, file, typed }) {
  const protection = findProtection({ root, file }) ?? (typed && typed.file !== file ? findProtection(typed) : null);
  if (protection) return deny(protection);

  const notes = [];
  if (samePath(file, layout(root).config)) notes.push(describeConfigEdit(file, input));
  if (config.enforcement !== 'off') {
    const rel = toRel(root, file);
    const found = classify(root, file);
    const problem = findProblem(root, config, found, rel);
    if (problem?.mode === 'block') return deny(problem.text);
    if (configErrors.length && takeTurn(root, session, 'invalid config')) {
      notes.push('The UX Superpowers config is invalid, so the defaults apply, no file counts as UI and no edit is checked. '
        + `To repair: ${quote(configErrors.join('; '))}`);
    }
    if (found.kind === 'approved-artifact') {
      const text = describeReopening(root, found.features[0], file, rel);
      if (takeTurn(root, session, `reopen ${sha256(text)}`)) notes.push(text);
    }
    if (problem?.mode === 'warn' && takeTurn(root, session, `edit ${rel}`)) notes.push(problem.text);
  }
  const text = notes.filter(Boolean).join('\n');
  return text ? note(text) : null;
}

// ---- Shell

/** Those of the features for which the event log has an edit of a UI file. */
function withLoggedCode(root, names) {
  const subjects = readEvents(root)
    .filter(({ type, subject }) => ['artifact.created', 'artifact.revised'].includes(type) && typeof subject === 'string')
    .map(({ subject }) => subject);
  const found = new Set();
  const end = Date.now() + SEARCH_MS;
  for (const subject of new Set(subjects.reverse())) {
    if (names.every((name) => found.has(name)) || Date.now() > end) break;
    // Not the feature in the event: a file can belong to several, and to others than on that day.
    for (const name of ownersOf(root, classify(root, path.resolve(root, subject)))) found.add(name);
  }
  return names.filter((name) => found.has(name));
}

function checkShell({ tool_input: input }, { root, config }) {
  if (startsApproval(input?.command)) {
    return deny('This starts Claude with a typed approval or rejection. Only a person can decide, by typing the command in a '
      + 'session of their own, and a command that an agent runs is not that. Show the user the request and wait.');
  }
  if (config.enforcement === 'off') return null;
  const release = findRelease(input?.command);
  const open = release ? unverified(root, featureSlugs(root)) : [];
  const built = new Set(withLoggedCode(root, open.map(({ feature }) => feature)));
  const held = open.filter(({ feature }) => built.has(feature));
  if (!held.length) return null;
  const text = `${release}: ${describeUnverified(held)}`;
  return config.enforcement === 'block' ? deny(text) : note(text);
}

function handle(input, ctx) {
  if (SHELLS.includes(input.tool_name)) return checkShell(input, ctx);
  return ctx.file ? checkFile(input, ctx) : null;
}

module.exports = { handle };
