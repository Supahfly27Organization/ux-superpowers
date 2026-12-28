'use strict';

// What the tests of the hooks share: hooks run as Claude Code runs them, and ways to read the answer.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readRecords } = require('../scripts/lib/records.cjs');
const { makeFeature } = require('./helpers.cjs');
const decisionSchema = require('../schemas/decision.schema.json');

const PLUGIN = path.join(__dirname, '..');
const HOOK = path.join(PLUGIN, 'scripts', 'hook.cjs');
const UX = path.join(PLUGIN, 'scripts', 'ux.cjs');
const DOCS = 'docs/ux-superpowers';
const EVENTS = {
  'session-start': 'SessionStart',
  'user-prompt-submit': 'UserPromptSubmit',
  'user-prompt-expansion': 'UserPromptExpansion',
  'pre-tool-use': 'PreToolUse',
  'post-tool-use': 'PostToolUse',
  'subagent-start': 'SubagentStart',
  'subagent-stop': 'SubagentStop',
  'pre-compact': 'PreCompact',
  stop: 'Stop',
};
const UX_PROMPT = 'Redesign the login page, it looks cluttered';
const DONE = 'The payment form is done and all tests pass.';

/** Everything that any hook printed in the test file that uses this. */
const printed = [];

/** Runs a program with text on stdin. Resolves with {exit, stdout, stderr}. */
function start(args, cwd, stdin) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd });
    const out = { stdout: '', stderr: '' };
    for (const name of ['stdout', 'stderr']) {
      child[name].setEncoding('utf8').on('data', (text) => { out[name] += text; });
    }
    child.on('error', reject).on('close', (exit) => resolve({ exit, ...out }));
    child.stdin.on('error', () => {}).end(stdin);
  });
}

async function runRaw(event, stdin) {
  const result = await start([HOOK, event], os.tmpdir(), stdin);
  printed.push({ event, ...result });
  assert.equal(result.exit, 0, result.stderr);
  return result;
}

/** Runs one hook as Claude Code does. Returns its text for PreCompact, else its JSON, or null for silence. */
async function hook({ root }, event, input = {}) {
  const common = { session_id: 's-1', cwd: root, hook_event_name: EVENTS[event] };
  const { stdout, stderr } = await runRaw(event, JSON.stringify({ ...common, ...input }));
  assert.equal(stderr, '');
  if (!stdout) return null;
  return event === 'pre-compact' ? stdout : JSON.parse(stdout);
}

const at = ({ root }, rel) => path.join(root, rel);
const contextOf = (output) => output?.hookSpecificOutput?.additionalContext;
const denialOf = (output) =>
  (output?.hookSpecificOutput?.permissionDecision === 'deny' ? output.hookSpecificOutput.permissionDecisionReason : undefined);

const beforeEdit = (project, rel, more = {}) =>
  hook(project, 'pre-tool-use', { tool_name: 'Edit', tool_input: { file_path: at(project, rel) }, ...more });
const beforeShell = (project, command, more = {}) =>
  hook(project, 'pre-tool-use', { tool_name: 'Bash', tool_input: { command }, ...more });
/** What Claude Code does when a tool has changed a file: the content is written, then the hook runs. */
function edit(project, rel, content, more = {}) {
  if (content !== undefined) project.write(rel, content);
  return hook(project, 'post-tool-use', { tool_name: 'Edit', tool_input: { file_path: at(project, rel) }, ...more });
}
const stop = (project, message = DONE, more = {}) =>
  hook(project, 'stop', { stop_hook_active: false, last_assistant_message: message, ...more });
const type = (project, command, args, more = {}) =>
  hook(project, 'user-prompt-expansion', { command_name: command, command_args: args, expansion_type: 'slash_command', ...more });

/** A project in which everything under src/ is UI. `config` is merged over that. */
function setup(t, { make = makeFeature, config = {}, ...options } = {}) {
  const project = make(options);
  t.after(project.cleanup);
  const { ui, ...rest } = config;
  project.write(`${DOCS}/config.json`, { schema: 'ux/config@1', ui: { include: ['src/**'], ...ui }, ...rest });
  return project;
}

/** A feature that is ready for code, in which this session has edited the form. */
async function setupEdited(t, { config, ...options } = {}) {
  const project = setup(t, { config, ...options });
  project.passUpTo('handoff');
  await edit(project, 'src/PayForm.tsx', 'export const PayForm = () => 1;\n');
  return project;
}

const review = ({ root }, id, check = 'ux-critique') =>
  start([UX, 'evidence', 'checkout', check, '--verdict', 'pass', '--by', `reviewer:${id}`], root, '');

/** What Claude Code reports after an edit: the changed lines, here with the whole file as one part. */
function patchOf(before, after) {
  const [old, now] = [before, after].map((text) => text.split('\n'));
  const lines = [...old.map((line) => `-${line}`), ...now.map((line) => `+${line}`)];
  return [{ oldStart: 1, oldLines: old.length, newStart: 1, newLines: now.length, lines }];
}

function decisions({ root }, owner = 'features/checkout') {
  const { records, problems } = readRecords(path.join(root, DOCS, owner, 'decisions'), decisionSchema);
  assert.deepEqual(problems, []);
  return records.map(({ data }) => data);
}

function eventsOf({ root }) {
  const dir = path.join(root, '.ux-superpowers/events');
  const lines = fs.readdirSync(dir).flatMap((name) => fs.readFileSync(path.join(dir, name), 'utf8').split('\n'));
  return lines.filter(Boolean).map((line) => JSON.parse(line));
}

/** Nothing that the hooks printed so far may let an edit through without a question. `least` guards against an empty look. */
function assertNothingAllowed(least) {
  assert.ok(printed.filter(({ stdout }) => stdout).length > least);
  for (const { stdout } of printed) assert.doesNotMatch(stdout, /"allow"|updatedInput/);
}

module.exports = {
  PLUGIN, HOOK, UX, DOCS, EVENTS, UX_PROMPT, DONE, printed, start, runRaw, hook, at, contextOf, denialOf, beforeEdit,
  beforeShell, edit, stop, type, setup, setupEdited, review, patchOf, decisions, eventsOf, assertNothingAllowed,
};
