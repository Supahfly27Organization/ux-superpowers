'use strict';

const { PROJECT, loadFeature, loadProject } = require('../lib/artifacts.cjs');
const { deriveFeature, deriveProject } = require('../lib/derive.cjs');
const { featureNames } = require('../lib/events.cjs');
const { checkpointOf } = require('../lib/gates.cjs');
const { classify, openIssues } = require('../lib/mapping.cjs');
const { toRel, uxCommand } = require('../lib/paths.cjs');
const { takeTurn } = require('../lib/session.cjs');
const { addContext, describeUnverified, holdsFile, listOf, oneLine, placeOf, quote, unverified } = require('./shared.cjs');

const SHELLS = ['Bash', 'PowerShell'];
const MAX_ISSUES = 3;

const note = (text) => addContext('PreToolUse', text);
const deny = (permissionDecisionReason) => ({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason },
});

// ---- Files

/** The command that writes the kind of record that this file is. */
function recordCommand(rel) {
  const { owner, inside } = placeOf(rel);
  const commands = {
    decisions: owner === PROJECT ? 'request project foundation' : `request ${owner} <checkpoint>`,
    evidence: `evidence ${owner} <check> --verdict <verdict> --by <role>:<agent-id>`,
    findings: `finding ${owner} --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>`,
  };
  return oneLine(uxCommand(commands[inside.split('/')[0].toLowerCase()]), 600);
}

/** What a change of an approved file reopens: its own approved nodes, and the approved ones that use them. */
function describeReopening(root, owner, file, rel) {
  // Shared nodes are used in every feature.
  const owners = owner === PROJECT ? [PROJECT, ...featureNames(root)] : [owner];
  const approved = owners.flatMap((name) => {
    const isProject = name === PROJECT;
    const { nodes } = isProject ? loadProject(root) : loadFeature(root, name);
    const status = isProject ? deriveProject(root) : deriveFeature(root, name);
    return [...nodes.values()]
      .filter((node) => (node.scope === 'project') === isProject && status.nodes[node.id] === 'approved')
      .map((node) => ({ ...node, checkpoint: `${checkpointOf(node)} of ${oneLine(name, 80)}` }));
  });
  const held = approved.filter((node) => holdsFile(root, node, file));
  const ids = new Set(held.map(({ id }) => id));
  const users = approved.filter((node) => !ids.has(node.id) && node.deps.some((id) => ids.has(id)));
  const checkpoints = [...new Set(held.map(({ checkpoint }) => checkpoint))];
  const direct = users.length
    ? ` These use them and need a new check too: ${listOf(users.map(({ id, checkpoint }) => `${id} (${checkpoint})`))}.`
    : '';
  return `${oneLine(rel)} holds approved content. Whatever changes in ${listOf([...ids])} loses its approval, `
    + `which reopens ${listOf(checkpoints)} and what comes after it.${direct}`;
}

/** Why a UI file should not be edited yet, or null. `mode` is what the config wants done about it. */
function findProblem(root, config, found, rel) {
  const name = oneLine(rel);
  if (found.kind === 'unknown-ui') {
    // Enforcement is the upper limit: in warn mode nothing but records is denied.
    const mode = config.ui.unknown === 'block' ? config.enforcement : config.ui.unknown;
    const text = `${name} counts as UI, but no feature or component claims it. Add it to "sources" in the feature.json of `
      + `the feature it belongs to, or create one: ${uxCommand('feature <slug> --title <title> --type <type>')}`;
    return mode === 'off' ? null : { mode, text };
  }
  const issues = openIssues(root, found);
  if (!issues.length) return null;
  const more = issues.length > MAX_ISSUES ? `\nAnd ${issues.length - MAX_ISSUES} more.` : '';
  const texts = issues.slice(0, MAX_ISSUES).map(({ message, next }) => `${oneLine(message, 400)}. Next: ${oneLine(next, 600)}`);
  return { mode: config.enforcement, text: `${name}: ${texts.join('\n')}${more}` };
}

function checkFile({ session_id: session }, { root, config, configErrors, file }) {
  const rel = toRel(root, file);
  const found = classify(root, file);
  if (found.kind === 'record') {
    return deny(`${oneLine(rel)} is a record, which only the ux command line and typed approvals write. Use: ${recordCommand(rel)}`);
  }
  if (config.enforcement === 'off') return null;

  const notes = [];
  if (found.kind === 'approved-artifact') notes.push(describeReopening(root, found.features[0], file, rel));
  const problem = findProblem(root, config, found, rel);
  if (problem?.mode === 'block') return deny(problem.text);
  if (problem && takeTurn(root, session, `edit ${rel}`)) notes.push(problem.text);
  if (configErrors.length && takeTurn(root, session, 'invalid config')) {
    notes.unshift('The UX Superpowers config is invalid, so the defaults apply, no file counts as UI and no edit is checked. '
      + `To repair: ${quote(configErrors.join('; '), 300)}`);
  }
  return notes.length ? note(notes.join('\n')) : null;
}

// ---- Shell

// Text in quotes and here-documents is content, not commands: a commit message may name a release command.
const CONTENT = [
  /<<-?[ \t]*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n[ \t]*\2(?=\s|\)|$)/g,
  /@(['"])\r?\n[\s\S]*?\n\1@/g,
  /'[^']*'|"(?:\\[\s\S]|[^"\\])*"/g,
];
// The program where a command starts, after assignments and words that run another command.
const START = '(?:^|[;&|(){}`\\n]|\\b(?:then|do|else)\\s)[ \\t]*'
  + '(?:(?:\\w+=[^\\s;&|]*|sudo|env|command|time|exec)[ \\t]+)*(?:[^\\s;&|(){}`]*[\\\\/])?';
const OPTIONS = '(?:-[^\\s;&|]+(?:[ \\t]+[^\\s;&|-][^\\s;&|]*)?[ \\t]+)*';
const RELEASE = new RegExp(`${START}(?:(gh)(?:\\.exe)?[ \\t]+${OPTIONS}(?:(pr)[ \\t]+(create|merge)|(release)[ \\t]+(create))`
  + `|(npm)(?:\\.cmd)?[ \\t]+${OPTIONS}(publish))(?![\\w-])`);

/** The release command in a shell command, such as "gh pr create", or null. Best effort: there are ways around it. */
function findRelease(command) {
  if (typeof command !== 'string' || !/\b(?:gh|npm)\b/.test(command)) return null;
  const bare = CONTENT.reduce((text, pattern) => text.replace(pattern, "''"), command.replace(/[\\`]\r?\n/g, ' '));
  const [, ...words] = RELEASE.exec(bare) ?? [];
  return words.filter(Boolean).join(' ') || null;
}

function checkShell({ tool_input: tool }, { root, config }) {
  if (config.enforcement === 'off') return null;
  const release = findRelease(tool?.command);
  const open = release ? unverified(root, featureNames(root)) : [];
  if (!open.length) return null;
  const text = `${release}: ${describeUnverified(open)}`;
  return config.enforcement === 'block' ? deny(text) : note(text);
}

function handle(input, ctx) {
  if (SHELLS.includes(input.tool_name)) return checkShell(input, ctx);
  return ctx.file ? checkFile(input, ctx) : null;
}

module.exports = { findRelease, handle };
