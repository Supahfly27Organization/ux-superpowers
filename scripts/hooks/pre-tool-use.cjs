'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, featureSlugs, isLocked, loadFeature, loadProject } = require('../lib/artifacts.cjs');
const { deriveFeature, deriveProject } = require('../lib/derive.cjs');
const { EDITS, LOST, inspectLog } = require('../lib/events.cjs');
const { checkpointOf, isAudit } = require('../lib/gates.cjs');
const { canonicalJson, sha256 } = require('../lib/hash.cjs');
const { classify, openIssues, unknownLevel } = require('../lib/mapping.cjs');
const { layout, matchGlob, samePath, toRel, uxCommand } = require('../lib/paths.cjs');
const { readPending } = require('../lib/requests.cjs');
const { isFirst } = require('../lib/session.cjs');
const {
  ASK_TO_REMOVE, addContext, describeUnverified, listOf, nameOf, nodesOfFile, ownersOf, placeOf, quote, readableSlugs, recordFolder,
  safeOwner, unverified,
} = require('./shared.cjs');
const { findRelease, runsApprovalHook, startsApproval } = require('./shell.cjs');

const SHELLS = ['Bash', 'PowerShell'];
const MAX_ISSUES = 3;
/** The settings that decide what these hooks check and who may approve. */
const GUARDING = ['enforcement', 'ui', 'approvals'];
/** When looking through the log and when the whole release check stops, well before the time limit of the hook. */
const LIMITS = { log: 4000, all: 7000 };
const OUT_OF_TIME = 'The check ran out of time before it knew';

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
function findProtection(root, { rel, found }) {
  if (matchGlob(rel, '.ux-superpowers/**')) {
    return `${quote(rel)} belongs to the local state of UX Superpowers, which only the ux command line and the hooks write: `
      + `open requests decide what a code approves.\nNext: ${uxCommand('status')}`;
  }
  if (found.kind !== 'record') return null;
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
  const owners = owner === PROJECT ? [PROJECT, ...readableSlugs(root)] : [owner];
  const approved = owners.flatMap((name) => {
    const isProject = name === PROJECT;
    const { nodes } = isProject ? loadProject(root) : loadFeature(root, name);
    const status = isProject ? deriveProject(root) : deriveFeature(root, name);
    const signedAt = (node) => `${checkpointOf(node, status.changeType)} of ${nameOf(name)}`;
    return [...nodes.values()]
      .filter((node) => (node.scope === 'project') === isProject && status.nodes[node.id] === 'approved')
      .map((node) => ({ ...node, checkpoint: signedAt(node) }));
  });
  const held = nodesOfFile(root, approved, file);
  const ids = new Set(held.map(({ id }) => id));
  const users = approved.filter((node) => !ids.has(node.id) && node.deps.some((id) => ids.has(id)));
  const checkpoints = [...new Set(held.map(({ checkpoint }) => checkpoint))];
  const direct = users.length
    ? ` These use them and need a new check too: ${listOf(users.map(({ id, checkpoint }) => `${id} (${checkpoint})`))}.`
    : '';
  return `${quote(rel)} holds approved content. Whatever changes in ${listOf([...ids])} loses its approval, `
    + `which reopens ${listOf(checkpoints)} and what comes after it.${direct}`;
}

/** The entries of `invalid` about files and folders that cannot be used, so that nobody knows which UI files they claim. */
function findUnusable({ feature, nodes, invalid }) {
  const read = new Set([...nodes.values()].map((node) => node.file));
  const isUnused = ({ file }) => file.endsWith('.json') && !read.has(file) && !(feature && file.endsWith('/feature.json'));
  const unusable = invalid.filter((problem) => isLocked(problem) || isUnused(problem));
  // Nobody can repair a file in a folder that keeps everybody out, so then only the folder is named.
  return unusable.filter(({ file }) => !unusable.some((other) => isLocked(other) && file.startsWith(`${other.file}/`)));
}

const unreadableArtifacts = (root) =>
  [loadProject(root), ...featureSlugs(root).map((name) => loadFeature(root, name, { withProject: false }))].flatMap(findUnusable);

function describeUnknown(root, config, rel) {
  const damaged = unreadableArtifacts(root);
  if (damaged.length) {
    const text = `${quote(rel)} counts as UI. Which feature claims it is not known, because these files cannot be read: `
      + `${listOf([...new Set(damaged.map(({ file }) => quote(file)))])}. Repair them first.`;
    // Claude can repair what is in a file, and has to be able to go on. Only a person can give access to it.
    const isForPerson = damaged.some(isLocked);
    const mode = config.ui.unknown === 'off' ? 'off' : 'warn';
    return {
      mode: isForPerson ? config.enforcement : mode,
      text: `${text}${isForPerson ? ' Tell the user, who has to give access to them.' : ''}\nNext: ${uxCommand('status')}`,
    };
  }
  return {
    mode: unknownLevel(config),
    text: `${quote(rel)} counts as UI, but no feature or component claims it, audits aside. Add it to "sources" in the feature.json of `
      + `the feature it belongs to, or create one.\nNext: ${uxCommand('feature <slug> --title <title> --type <type>')}`,
  };
}

/** True when only audits claim the UI file. That says nothing about an edit. */
function isOnlyAudited(root, { features, components }) {
  const typeOf = (name) => loadFeature(root, name, { withProject: false }).feature?.changeType;
  if (!features.length || !features.every((name) => isAudit(typeOf(name)))) return false;
  const { nodes } = loadProject(root);
  return !components.some((id) => nodes.has(id));
}

/** The next command for an issue. A person who has a request already should not get another one. */
function describeNext({ feature, next, waitsAt }, pending) {
  const open = pending.find((request) => request.feature === waitsAt.feature && request.checkpoint === waitsAt.checkpoint);
  if (open) return ` A request for this waits for a person. Print it again and show it.\nNext: ${uxCommand(`show ${open.code}`)}`;
  return `\nNext: ${safeOwner(feature) ? next : uxCommand('status')}`;
}

/** Why a UI file should not be edited yet, as {mode, text}, or null. */
function findProblem(root, config, found, rel) {
  if (found.kind === 'unreadable') {
    return { mode: config.enforcement, text: `${quote(rel)} cannot be checked: ${found.why}. Tell the user.\nNext: ${uxCommand('status')}` };
  }
  if (!['unknown-ui', 'component', 'feature'].includes(found.kind)) return null;
  if (found.kind === 'unknown-ui' || isOnlyAudited(root, found)) return { ...describeUnknown(root, config, rel), isUnknown: true };
  const issues = openIssues(root, found);
  if (!issues.length) return null;
  // They only add to a refusal, so it does not wait for a folder that cannot be read.
  const { pending } = readPending(root);
  const texts = issues.slice(0, MAX_ISSUES).map((issue) => `${quote(issue.message, 400)}${describeNext(issue, pending)}`);
  if (issues.length > MAX_ISSUES) texts.push(`And ${issues.length - MAX_ISSUES} more.`);
  // The denial would ask for a repair that the rule for records denies.
  const isStray = ({ file }) => recordFolder(root, file);
  if (issues.some(({ feature }) => (feature === PROJECT ? deriveProject(root) : deriveFeature(root, feature)).invalid.some(isStray))) {
    texts.push(ASK_TO_REMOVE);
  }
  return { mode: config.enforcement, text: `${quote(rel)}: ${texts.join('\n')}` };
}

/** What to tell about a file that may be edited. */
function collectNotes({ session_id: session, tool_input: input }, { root, config, configErrors, paths }, problem) {
  const notes = [];
  const settings = paths.find(({ file }) => samePath(file, layout(root).config));
  if (settings) notes.push(describeConfigEdit(settings.file, input));
  if (config.enforcement === 'off') return notes;
  if (configErrors.length && isFirst(root, session, 'invalid config')) {
    notes.push('The UX Superpowers config is invalid, so the defaults apply, no file counts as UI and no edit is checked. '
      + `To repair: ${quote(configErrors.join('; '))}`);
  }
  for (const { file, rel, found } of paths) {
    if (found.kind !== 'approved-artifact') continue;
    const text = describeReopening(root, found.features[0], file, rel);
    if (isFirst(root, session, `reopen ${sha256(text)}`)) notes.push(text);
  }
  if (problem?.mode === 'warn' && isFirst(root, session, `edit ${problem.rel}`)) notes.push(problem.text);
  return notes;
}

/** The strictest of the problems, or null. */
const findStrictest = (problems) =>
  problems.find(({ mode }) => mode === 'block') ?? problems.find(({ mode }) => mode === 'warn') ?? null;

/** What the file is to the workflow, with a kind of its own when the features cannot be read. */
function look(root, file, cache) {
  try {
    return classify(root, file, cache);
  } catch (error) {
    if (!error.isUnreadable) throw error;
    return { kind: 'unreadable', features: [], components: [], why: error.message };
  }
}

function checkFile(input, touched) {
  const places = touched.map((place) => {
    const cache = {};
    const paths = place.files.map((file) => ({ file, rel: toRel(place.root, file), found: look(place.root, file, cache) }));
    return { ...place, paths };
  });
  const [protection] = places.flatMap(({ root, paths }) => paths.map((item) => findProtection(root, item))).filter(Boolean);
  if (protection) return deny(protection);

  const judged = places.map(({ root, config, paths }) => paths.flatMap(({ rel, found }) =>
    (config.enforcement === 'off' ? [] : [{ ...findProblem(root, config, found, rel), kind: found.kind, rel }])));
  // One path that is claimed is enough: the other one is only another way to the same file.
  const isClaimed = judged.flat().some(({ kind, isUnknown }) => ['component', 'feature'].includes(kind) && !isUnknown);
  const problems = judged.map((list) => findStrictest(list.filter(({ isUnknown }) => !(isUnknown && isClaimed))));
  const blocking = problems.find((problem) => problem?.mode === 'block');
  if (blocking) return deny(blocking.text);
  const text = places.flatMap((place, i) => collectNotes(input, place, problems[i])).filter(Boolean).join('\n');
  return text ? note(text) : null;
}

// ---- Shell

/**
 * The features for which the event log has an edit of a UI file, as {built, gap}. `gap` says why the search is
 * not complete, or is null: it ends at `end`, and a log that cannot be used says nothing about any feature.
 */
function findBuilt(root, names, end) {
  const { events, problem } = inspectLog(root);
  const gap = problem && `${problem.message}. Until then nobody knows`;
  const paths = events
    .filter(({ type, subject }) => [...EDITS, LOST].includes(type) && typeof subject === 'string')
    .flatMap(({ subject, data }) => (typeof data?.typed === 'string' ? [subject, data.typed] : [subject]));
  const nodes = new Map();
  const nodesOf = (name) => {
    if (!nodes.has(name)) nodes.set(name, loadFeature(root, name).nodes);
    return nodes.get(name);
  };
  const cache = {};
  const built = new Set();
  for (const rel of new Set(paths.reverse())) {
    if (names.every((name) => built.has(name))) break;
    if (Date.now() >= end) return { built, gap: gap ?? OUT_OF_TIME };
    // Not the feature in the event: a file can belong to several, and to others than on that day.
    for (const name of ownersOf(root, classify(root, path.resolve(root, rel), cache), nodesOf)) built.add(name);
  }
  return { built, gap };
}

/** The files of a feature that keep us from knowing which UI files it claims. Code of shared components is not its own. */
const damageOf = (root, name) => findUnusable(loadFeature(root, name, { withProject: false }))
  // A folder without a feature.json is what a removed feature leaves behind.
  .filter(({ file, message }) => !(file.endsWith('/feature.json') && message === 'does not exist'))
  .map(({ file }) => file);

/** The features with code that lack verified, as `held`, and as `gaps` a sentence about each reason why others could not be checked. */
function findUnreleasable(root, limits) {
  const start = Date.now();
  let names;
  try {
    names = featureSlugs(root);
  } catch (error) {
    if (!error.isUnreadable) throw error;
    return { held: [], gaps: [`${error.message}. Until then nobody knows whether they have code that is not verified.`] };
  }
  const { built, gap } = findBuilt(root, names, start + limits.log);
  const held = [];
  const unknown = [];
  const damaged = [];
  for (const name of [...names].sort((a, b) => built.has(b) - built.has(a))) {
    const damage = built.has(name) || gap ? [] : damageOf(root, name);
    if (!built.has(name) && !gap && !damage.length) continue;
    const isLate = Date.now() >= start + limits.all;
    const [status] = isLate ? [] : unverified(root, [name]);
    if (status && built.has(name)) held.push(status);
    else if (damage.length) damaged.push(...damage);
    else if (status || isLate) unknown.push(name);
  }
  const what = 'have code that is not verified';
  return { held, gaps: [
    ...(unknown.length ? [`${gap ?? OUT_OF_TIME} whether these features ${what}: ${listOf(unknown.map(nameOf))}.`] : []),
    ...(damaged.length ? [`Nobody knows whether some features ${what}, because these cannot be read: ${listOf([...new Set(damaged)].map((file) => quote(file)))}. `
      + 'Repair them first.'] : []),
  ] };
}

const describeGaps = (gaps, isBlocking) => [
  ...gaps, ...(isBlocking ? ['Tell the user, who can run this command themselves when no such code is left.'] : []), `Next: ${uxCommand('status')}`,
].join('\n');

function checkShell({ tool_input: input }, { root, config, limits = LIMITS }) {
  if (startsApproval(input?.command)) {
    return deny('This starts Claude with a typed approval or rejection. Only a person can decide, by typing the command in a '
      + 'session of their own, and a command that an agent runs is not that. Show the user the request and wait.');
  }
  if (runsApprovalHook(input?.command)) {
    return deny('This runs the hook that records a typed approval or rejection. Only a person can decide, by typing the command in '
      + 'Claude Code. Show the user the request and wait. To test the hook, the user can run this in a terminal of their own.');
  }
  if (config.enforcement === 'off') return null;
  const release = findRelease(input?.command);
  if (!release) return null;
  const { held, gaps } = findUnreleasable(root, limits);
  const isBlocking = config.enforcement === 'block';
  const texts = [
    ...(held.length ? [describeUnverified(held)] : []), ...(gaps.length ? [describeGaps(gaps, isBlocking)] : []),
  ];
  if (!texts.length) return null;
  const text = `${release}: ${texts.join('\n')}`;
  return isBlocking ? deny(text) : note(text);
}

function handle(input, context) {
  if (SHELLS.includes(input.tool_name)) return checkShell(input, context);
  return checkFile(input, context.places);
}

module.exports = { handle };
