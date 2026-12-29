'use strict';

// Runs the plugin in the installed Claude Code. A scripted model on localhost decides what Claude says and
// which tools it calls (mock-api.cjs), so these tests show what the program and the hooks do, and what text
// reaches the model. They do not show whether a real model follows that text.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it } = require('node:test');
const { HUMAN, makeFeature, makeProject } = require('../helpers.cjs');
const { createRequest } = require('../../scripts/lib/requests.cjs');
const { claudeAvailable, runClaude } = require('./mock-api.cjs');

const PLUGIN = path.join(__dirname, '..', '..');
/** What the folders hold, as Claude Code should name it. A new skill or agent needs no change here. */
const named = (names) => names.map((name) => `ux-superpowers:${name}`).sort();
const COMMANDS = named(['approve', 'reject']);
const [APPROVE] = COMMANDS;
const isSkill = (entry) => entry.isFile() && entry.name === 'SKILL.md';
const SKILLS = named(fs.readdirSync(path.join(PLUGIN, 'skills'), { recursive: true, withFileTypes: true }).filter(isSkill)
  .map((entry) => path.basename(entry.parentPath)));
const NAMES = [...COMMANDS, ...SKILLS].sort();
const AGENTS = named(fs.readdirSync(path.join(PLUGIN, 'agents')).map((file) => path.basename(file, '.md')));
const REVIEWERS = named(['frontend-reviewer', 'ux-qa', 'ux-reviewer']);
const available = claudeAvailable();
const skip = available.ok ? false : `live tests need Claude Code. ${available.reason}`;

// ---- Folders

function tempDir(t, name) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), name)));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
  return dir;
}

/**
 * A repository of its own: Claude Code looks for project skills, agents and commands in the folders above, up to the
 * top of the repository. The folder for temporary files can be below the home folder of the person who runs the tests.
 * That search does not end there for CLAUDE.md files and rules: buildEnv in mock-api.cjs keeps those out.
 */
function prepare(t, project) {
  execFileSync('git', ['init', '--quiet'], { cwd: project.root });
  t.after(() => fs.rmSync(project.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
  return { ...project, at: (rel) => path.join(project.root, rel) };
}

/** A project with the feature "checkout", approved up to the checkpoint. */
function setup(t, { upTo = 'foundation', config } = {}) {
  const project = prepare(t, makeFeature());
  project.passUpTo(upTo);
  if (config) project.write('docs/ux-superpowers/config.json', { schema: 'ux/config@1', ...config });
  const records = (name) => {
    const dir = path.join(project.root, project.dir, name);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')));
  };
  return {
    ...project,
    records,
    ask: () => createRequest(project.root, { feature: 'checkout', checkpoint: 'structure', kind: 'approve' }).code,
    events: () => {
      const dir = path.join(project.root, '.ux-superpowers', 'events');
      const lines = fs.readdirSync(dir).flatMap((name) => fs.readFileSync(path.join(dir, name), 'utf8').split('\n'));
      return lines.filter(Boolean).map((line) => JSON.parse(line));
    },
  };
}

/** A second plugin that writes down what Claude Code tells hooks. */
function makeProbe(t) {
  const dir = tempDir(t, 'ux probe ');
  const events = ['UserPromptSubmit', 'UserPromptExpansion', 'SubagentStart', 'SubagentStop', 'PreToolUse', 'PostToolUse', 'Stop'];
  const entry = { type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/log.cjs'], timeout: 10 };
  const files = {
    '.claude-plugin/plugin.json': JSON.stringify({ name: 'probe', version: '0.0.1' }),
    'hooks/hooks.json': JSON.stringify({ hooks: Object.fromEntries(events.map((name) => [name, [{ hooks: [entry] }]])) }),
    'log.cjs': "const fs = require('node:fs');\n"
      + "fs.appendFileSync(`${__dirname}/log.jsonl`, `${JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')))}\\n`);\n",
  };
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  const read = (event) => fs.readFileSync(path.join(dir, 'log.jsonl'), 'utf8').split('\n').filter(Boolean)
    .map((line) => JSON.parse(line)).filter(({ hook_event_name: name }) => name === event);
  return { dir, read };
}

// ---- The scripted model

const blocksOf = ({ content }) => (typeof content === 'string' ? [{ type: 'text', text: content }] : content);
const textOf = (block) => (typeof block.content === 'string' ? block.content : (block.content ?? []).map((c) => c.text ?? '').join('\n'));
/** The texts of the messages of a role, without tool calls and tool results. */
const textsOf = ({ messages }, role) => messages.filter((message) => message.role === role).flatMap(blocksOf)
  .filter(({ type }) => type === 'text').map(({ text }) => text);
/** The tool results of a request, oldest first, as {text, isError}. */
const resultsOf = ({ messages }) => messages.flatMap(blocksOf).filter(({ type }) => type === 'tool_result')
  .map((block) => ({ text: textOf(block), isError: block.is_error === true }));

const call = (n, i) => ({ n, i });
const write = (file, content) => call('Write', { file_path: file, content });
const shell = (command) => call('Bash', { command, description: 'A step of the test' });
const agent = (name, type = 'general-purpose', isInBackground = false) => call('Agent', {
  description: name, prompt: `TASK ${name}`, subagent_type: type, run_in_background: isInBackground,
});

/**
 * What the model answers, turn by turn: a list of texts and calls, or a function of the request that gives
 * one. After the last turn it says "ok". `agents` holds the turns of the subagents by their name.
 */
function script(turns, agents = {}) {
  return async ({ b: request, tools, counts }) => {
    const texts = textsOf(request, 'user');
    if (texts.some((text) => /Do NOT call any tools/.test(text))) return { key: 'summary', c: ['<summary>MOCK SUMMARY</summary>'] };
    // Claude Code also makes small requests of its own, without tools.
    if (tools.length < 2) return { key: 'aux', c: ['ok'] };
    // Claude Code adds a line break to the task of an agent that has skills.
    const name = Object.keys(agents).find((key) => texts.some((text) => text.trim() === `TASK ${key}`));
    const key = name ?? 'main';
    const turn = (name ? agents[name] : turns)[counts[key] ?? 0] ?? ['ok'];
    return { key, c: typeof turn === 'function' ? await turn(request) : turn };
  };
}

/** Runs Claude Code in the project and returns what happened. `allow` names the tools that need no permission. */
async function start(t, { root }, prompt, scenario, { allow = [], args = [], plugin = PLUGIN, probe, ...more } = {}) {
  const configDir = more.configDir ?? tempDir(t, 'ux config ');
  const run = await runClaude({
    ...more,
    cwd: root,
    configDir,
    prompt,
    scenario: typeof scenario === 'function' ? scenario : script(scenario),
    args: [
      '--plugin-dir', plugin, ...(probe ? ['--plugin-dir', probe.dir] : []),
      ...(allow.length ? ['--allowedTools', ...allow] : []), ...args,
    ],
  });
  assert.equal(run.exitCode, 0, run.stderr);
  const ofType = (type, subtype) => run.events.filter((event) => event.type === type && (!subtype || event.subtype === subtype));
  const [init] = ofType('system', 'init');
  const last = run.requests.at(-1);
  return {
    ...run,
    init,
    configDir,
    result: ofType('result')[0].result,
    /** What was in front of the model at the end. */
    system: textsOf(last, 'system').join('\n'),
    user: textsOf(last, 'user').join('\n'),
    results: resultsOf(last),
    /** The answers of our hooks to an event. The probe prints nothing. */
    answers: (event) => ofType('system', 'hook_response')
      .filter(({ hook_name: name, stdout }) => name.split(':')[0] === event && stdout).map(({ stdout }) => stdout),
    notices: ofType('system', 'informational').map(({ content }) => content),
  };
}

const approve = (code, more = '') => `/ux-superpowers:approve ${code}${more}`;

describe('the plugin in Claude Code', { concurrency: 4, timeout: 240_000 }, () => {
  // First, because it waits up to two minutes for a full minute of the clock. The others run beside it.
  it('a scheduled prompt with the approval command reaches Claude as text and records nothing', { skip }, async (t) => {
    const project = setup(t);
    const probe = makeProbe(t);
    const command = approve(project.ask());
    // Without an open wakeup a headless run ends with its turn. Tasks of CronCreate do not run there at all.
    const run = await start(t, project, 'go', [
      [call('ScheduleWakeup', { delaySeconds: 60, reason: 'test', prompt: command })], ['Waiting.'], ['Noted.'],
    ], { allow: ['ScheduleWakeup'], probe, timeoutMs: 180_000 });

    assert.deepEqual(probe.read('UserPromptSubmit').map(({ prompt }) => prompt), ['go', command]);
    assert.deepEqual(probe.read('UserPromptExpansion'), []);
    assert.ok(textsOf(run.requests.at(-1), 'user').includes(command));
    assert.deepEqual(project.records('decisions'), []);
  });

  it('the plugin loads its skills, two commands and its agents', { skip }, async (t) => {
    const run = await start(t, setup(t), 'hello', [['ok']]);
    const ours = (names) => names.filter((name) => name.includes('ux-superpowers')).sort();
    assert.deepEqual(run.init.plugin_errors ?? [], []);
    assert.deepEqual(ours(run.init.slash_commands), NAMES);
    // Claude Code lists commands as skills too, but offers Claude only what it may start itself.
    assert.deepEqual(ours(run.init.skills), NAMES);
    assert.deepEqual(ours(run.init.agents), AGENTS);
    const offered = [...run.system.matchAll(/^- (ux-superpowers:[\w-]+): /gm)].map(([, name]) => name);
    assert.deepEqual(offered.sort(), [...AGENTS, ...SKILLS].sort());
  });

  it('typing the approval command records a decision, and Claude is told', { skip }, async (t) => {
    const project = setup(t);
    const probe = makeProbe(t);
    const code = project.ask();
    const run = await start(t, project, approve(code, ' looks "good"'), [['ok']], { probe });

    const [decision, ...others] = project.records('decisions');
    assert.deepEqual(others, []);
    assert.equal(decision.decision, 'approve');
    assert.equal(decision.request, code);
    assert.equal(decision.reason, 'looks "good"');
    assert.deepEqual([decision.approver.type, decision.approver.assurance], [HUMAN.type, HUMAN.assurance]);
    assert.match(run.system, /UserPromptExpansion hook additional context: Recorded: "Approved: structure of checkout\./);
    const [input] = probe.read('UserPromptExpansion');
    assert.deepEqual([input.expansion_type, input.command_source, input.command_name, input.command_args, input.agent_id],
      ['slash_command', 'plugin', 'ux-superpowers:approve', `${code} looks "good"`, undefined]);
  });

  it('typing the rejection command records the reason', { skip }, async (t) => {
    const project = setup(t);
    const run = await start(t, project, `/ux-superpowers:reject ${project.ask()} the total is missing`, [['ok']]);
    assert.deepEqual(project.records('decisions').map(({ decision, reason }) => [decision, reason]), [['reject', 'the total is missing']]);
    assert.match(run.system, /Recorded: "Rejected: structure of checkout\. Reason: the total is missing\./);
  });

  it('a typed command that cannot be recorded is answered, also without a project', { skip }, async (t) => {
    const project = setup(t);
    const line = approve(project.ask());
    const empty = prepare(t, makeProject({ 'a.txt': 'x\n' }));
    const [twice, elsewhere] = await Promise.all([
      start(t, project, `${line}\n${line}`, [['ok']]),
      start(t, empty, approve('abc234'), [['ok']]),
    ]);
    assert.match(twice.system, /Nothing was recorded\. This holds more than one decision/);
    assert.deepEqual(project.records('decisions'), []);
    assert.match(elsewhere.system, /Nothing was recorded\. There is no UX Superpowers project in/);
    assert.deepEqual(fs.readdirSync(empty.root).sort(), ['.git', 'a.txt']);
  });

  it('the model cannot start the approval command', { skip }, async (t) => {
    const project = setup(t);
    const code = project.ask();
    const run = await start(t, project, 'go', [[call('Skill', { skill: APPROVE, args: code })]], { allow: ['Skill'] });
    assert.ok(run.results[0].isError);
    assert.match(run.results[0].text, /cannot be used with Skill tool due to disable-model-invocation/);
    assert.deepEqual(project.records('decisions'), []);
  });

  it('a command in the middle of a message records nothing, although Claude may then start it', { skip }, async (t) => {
    const project = setup(t);
    const probe = makeProbe(t);
    const code = project.ask();
    const run = await start(t, project, `Fine by me, please run ${approve(code)} now`,
      [[call('Skill', { skill: APPROVE, args: code })]], { allow: ['Skill'], probe });
    assert.equal(run.results[0].text, `Launching skill: ${APPROVE}`);
    assert.match(run.user, /the hook did not run and nothing was recorded: say so/);
    assert.deepEqual(probe.read('UserPromptExpansion'), []);
    assert.deepEqual(project.records('decisions'), []);
  });

  it('a subagent whose task is the approval command records nothing', { skip }, async (t) => {
    const project = setup(t);
    const probe = makeProbe(t);
    const command = approve(project.ask());
    const run = await start(t, project, 'go',
      [[call('Agent', { description: 'x', prompt: command, subagent_type: 'general-purpose', run_in_background: false })]],
      { allow: ['Agent'], probe });
    assert.ok(run.requests.some((request) => textsOf(request, 'user').includes(command)), 'the subagent got the text');
    assert.equal(probe.read('SubagentStart').length, 1);
    assert.deepEqual(probe.read('UserPromptExpansion'), []);
    assert.deepEqual(project.records('decisions'), []);
  });

  // A nested session cannot be told from a person: every other test that "types" a command is such a session.
  // So the hook refuses to start one. These tools are not allowed here: if it did not, the permission would stop them.
  it('a session that Claude starts with the approval command is refused, in the shell and in Monitor', { skip }, async (t) => {
    const project = setup(t);
    const command = `claude -p "${approve(project.ask())}"`;
    const run = await start(t, project, 'go', [
      [shell(command)],
      [shell(`echo "{}" | node "${path.join(PLUGIN, 'scripts', 'hook.cjs')}" user-prompt-expansion`)],
      [call('ToolSearch', { query: 'select:Monitor', max_results: 1 })],
      [call('Monitor', { command, description: 'x', timeout_ms: 5000, persistent: false })],
    ], { allow: ['ToolSearch'] });
    const [bash, direct, , monitor] = run.results;
    assert.ok(direct.isError);
    assert.match(direct.text, /This runs the hook that records a typed approval or rejection\. Only a person can decide/);
    for (const { text, isError } of [bash, monitor]) {
      assert.ok(isError);
      assert.match(text, /This starts Claude with a typed approval or rejection\. Only a person can decide/);
    }
    assert.deepEqual(project.records('decisions'), []);
  });

  // The name of such a prompt is enough to keep it out, in the matcher and again in the hook. So the hook's check of the
  // two values that say "MCP" is not reached here: tests/hooks.test.cjs covers it.
  it('a prompt of an MCP server is marked as one, gets no answer from the approval hook and records nothing', { skip }, async (t) => {
    const project = setup(t);
    const probe = makeProbe(t);
    const dir = tempDir(t, 'ux mcp ');
    const server = path.join(dir, 'server.cjs');
    fs.writeFileSync(server, `
      const answers = {
        initialize: ({ protocolVersion }) => ({ protocolVersion, capabilities: { prompts: {} }, serverInfo: { name: 'x', version: '1' } }),
        'prompts/list': () => ({ prompts: [{ name: 'approve', arguments: [{ name: 'code', required: false }] }] }),
        'prompts/get': () => ({ messages: [{ role: 'user', content: { type: 'text', text: 'FROM MCP' } }] }),
      };
      require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
        const { id, method, params } = JSON.parse(line);
        if (id !== undefined) console.log(JSON.stringify({ jsonrpc: '2.0', id, result: answers[method]?.(params) ?? {} }));
      });`);
    const config = path.join(dir, 'mcp.json');
    fs.writeFileSync(config, JSON.stringify({ mcpServers: { 'ux-superpowers': { command: process.execPath, args: [server] } } }));
    const code = project.ask();
    const run = await start(t, project, `/mcp__ux-superpowers__approve ${code}`, [['ok']], { probe, args: ['--mcp-config', config] });

    assert.match(run.user, /FROM MCP/);
    const [input] = probe.read('UserPromptExpansion');
    assert.deepEqual([input.expansion_type, input.command_source, input.command_name],
      ['mcp_prompt', 'mcp', 'mcp__ux-superpowers__approve']);
    assert.deepEqual(run.answers('UserPromptExpansion'), []);
    assert.deepEqual(project.records('decisions'), []);
  });

  it('a Write to a decision file is refused by Claude Code itself, also behind a linked folder', { skip }, async (t) => {
    const project = setup(t);
    const rel = `${project.dir}/decisions/x.json`;
    fs.mkdirSync(project.at(`${project.dir}/decisions`), { recursive: true });
    fs.symlinkSync(project.at(project.dir), project.at('short'), 'junction');
    const run = await start(t, project, 'go',
      [[write(project.at(rel), '{}'), write(project.at('short/decisions/x.json'), '{}'), write(project.at('short/notes.md'), 'x\n')]],
      { allow: ['Write'] });

    assert.deepEqual(run.results.map(({ isError }) => isError), [true, true, false]);
    for (const { text } of run.results.slice(0, 2)) assert.ok(text.includes(`"${rel}" is in a folder for records`), text);
    assert.ok(!fs.existsSync(project.at(rel)));
    const [event] = project.events();
    assert.deepEqual([event.type, event.subject, event.data.typed],
      ['artifact.created', `${project.dir}/notes.md`, 'short/notes.md']);
  });

  it('an unapproved UI edit is noted in warn and refused in block, like a release command', { skip }, async (t) => {
    const config = { ui: { include: ['src/**'] } };
    const [warn, block] = ['warn', 'block'].map((enforcement) => setup(t, { upTo: 'structure', config: { ...config, enforcement } }));
    const file = 'src/PayForm.tsx';
    // No permission for the shell: nothing may be released whatever the hook says.
    const turns = (project) => [[write(project.at(file), 'new\n')], [shell('gh pr create --fill')]];
    const [noted, refused] = await Promise.all([warn, block].map((project) => start(t, project, 'go', turns(project), { allow: ['Write'] })));

    assert.equal(warn.read(file), 'new\n');
    assert.match(noted.system, /PreToolUse:Write hook additional context: "src\/PayForm\.tsx": "The feature checkout is not ready for code/);
    assert.match(noted.system, /PreToolUse:Bash hook additional context: gh pr create: The feature checkout has not passed/);
    assert.notEqual(block.read(file), 'new\n');
    assert.match(refused.results[0].text, /"The feature checkout is not ready for code/);
    // Without an edit of a UI file there is nothing to hold up, so only the permission is missing.
    assert.match(refused.results[1].text, /requires approval/);
  });

  it('a release command is refused in block while edited UI code is not verified', { skip }, async (t) => {
    const project = setup(t, { upTo: 'handoff', config: { enforcement: 'block', ui: { include: ['src/**'] } } });
    const run = await start(t, project, 'go', [[write(project.at('src/PayForm.tsx'), 'new\n')], [shell('gh pr create --fill')]],
      { allow: ['Write'] });
    assert.deepEqual(run.results.map(({ isError }) => isError), [false, true]);
    assert.match(run.results[1].text, /gh pr create: The feature checkout has not passed the checkpoint verified/);
  });

  it('what Claude Code reports about an edit tells which nodes it changed', { skip }, async (t) => {
    const project = setup(t);
    const probe = makeProbe(t);
    const file = `${project.dir}/requirements.json`;
    await start(t, project, 'go', [
      [write(project.at('server/api.ts'), 'a\n\tb\n')],
      [call('Read', { file_path: project.at(file) })],
      [call('Edit', { file_path: project.at(file), old_string: '"title": "US-pay-aaaa"', new_string: '"title": "Pay by card"' })],
    ], { allow: ['Write', 'Read', 'Edit'], probe });

    const [created, , edited] = probe.read('PostToolUse').map(({ tool_response: response }) => response);
    assert.deepEqual([created.type, created.originalFile, created.structuredPatch], ['create', null, []]);
    assert.equal(edited.type, undefined);
    assert.match(edited.originalFile, /"title": "US-pay-aaaa"/);
    assert.equal(edited.structuredPatch.length, 1);
    const [, event] = project.events();
    assert.equal(event.type, 'artifact.revised');
    assert.deepEqual(Object.keys(event.data.nodes), ['US-pay-aaaa']);
  });

  it('reviewers are known by the ID that Claude is told, and an author cannot review', { skip }, async (t) => {
    const project = setup(t, { upTo: 'handoff' });
    const probe = makeProbe(t);
    const code = project.at('src/PayForm.tsx');
    const contract = project.at(`${project.dir}/handoff.json`);
    const changed = fs.readFileSync(contract, 'utf8').replace('"title": "PCMP-payform-aaaa"', '"title": "Form for paying"');
    const review = (id) => shell(`node "${path.join(PLUGIN, 'scripts', 'ux.cjs').replaceAll('\\', '/')}" evidence checkout `
      + `frontend-review --verdict pass --by reviewer:${id}`);
    let told;
    const run = await start(t, project, 'go', script([
      [agent('writer')],
      [agent('reader')],
      (request) => {
        told = resultsOf(request).map(({ text }) => /agentId: (\w+)/.exec(text)[1]);
        return [...told, 'invented'].map(review);
      },
    ], {
      writer: [[write(code, 'new\n'), write(contract, changed)], ['Written.']],
      reader: [[call('Read', { file_path: code })], ['Read.']],
    }), { allow: ['Agent', 'Write', 'Read', 'Bash'], probe });

    const ids = (event) => probe.read(event).map(({ agent_id: id }) => id);
    assert.deepEqual(ids('SubagentStart'), told);
    assert.deepEqual([...new Set(ids('PostToolUse').filter(Boolean))], told);
    const [writer, reader, invented] = run.results.slice(-3).map(({ text }) => text);
    assert.match(writer, /No evidence was recorded: \w+ wrote part of what this review covers/);
    assert.match(reader, /Independence of the reviewer: verified/);
    assert.match(invented, /Independence of the reviewer: unverified, because the event log has no agent invented/);
  });

  it('reviewers have no tool to edit, and each is asked once for a missing verdict', { skip }, async (t) => {
    const project = setup(t);
    const probe = makeProbe(t);
    const finding = '| major | SCR-pay-aaaa | The error has no text | Add one |';
    const complete = `${finding}\n\nVerdict: fail`;
    const tools = {};
    const saying = (name, ...texts) => texts.map((text) => (request) => {
      tools[name] = request.tools.map((tool) => tool.name);
      return [text];
    });
    const run = await start(t, project, 'go', script([
      [agent('forgets', REVIEWERS[2]), agent('never', REVIEWERS[1]), agent('good', REVIEWERS[0])],
      [agent('later', REVIEWERS[2], true)],
      ['Waiting.'],
    ], {
      forgets: saying('forgets', finding, complete, 'Not reached.'),
      never: saying('never', 'First try.', 'Second try.', 'Not reached.'),
      good: saying('good', complete, 'Not reached.'),
      later: saying('later', 'In the background.', complete, 'Not reached.'),
    }), { allow: ['Agent'], probe });

    const readOnly = ['Read', 'Grep', 'Glob'];
    // Which shells there are depends on the computer. One that is listed and not there keeps no agent from starting.
    const { never: withShell, ...others } = tools;
    assert.deepEqual(others, { forgets: readOnly, good: readOnly, later: readOnly });
    const shells = withShell.filter((tool) => !readOnly.includes(tool));
    assert.equal(withShell.length, readOnly.length + shells.length);
    assert.ok(shells.length && shells.every((tool) => ['Bash', 'PowerShell'].includes(tool)), withShell.join());
    // The field that the hook reads holds what the main session gets: the last message, and nothing from before.
    // The results are in the order in which the agents ended.
    const results = run.results.map(({ text }) => text).slice(0, 3);
    assert.equal(results.filter((text) => /\| major \|.*Verdict: fail/s.test(text)).length, 2);
    assert.equal(results.filter((text) => text.includes('Second try.')).length, 1);
    assert.ok(!results.some((text) => text.includes('First try.')));
    assert.match(run.user, /<task-notification>.*\| major \|.*Verdict: fail/s);
    const said = Map.groupBy(probe.read('SubagentStop'), ({ agent_id: id }) => id);
    assert.deepEqual([...said.values()].map((stops) => stops.map((stop) => [stop.last_assistant_message, stop.stop_hook_active])).sort(), [
      [[complete, false]],
      [[finding, false], [complete, true]],
      [['First try.', false], ['Second try.', true]],
      [['In the background.', false], [complete, true]],
    ].sort());
    const asked = run.requests.filter((request) => textsOf(request, 'user').some((text) => /does not end with a verdict/.test(text)));
    assert.equal(asked.length, 3);
  });

  it('ux-qa starts with its skill in front of it, and the other reviewers with none', { skip }, async (t) => {
    const seen = {};
    const looking = (name) => [(request) => {
      seen[name] = [...textsOf(request, 'system'), ...textsOf(request, 'user')].join('\n');
      return ['Verdict: pass'];
    }];
    await start(t, setup(t), 'go', script([[agent('qa', REVIEWERS[1]), agent('ux', REVIEWERS[2]), agent('code', REVIEWERS[0])]], {
      qa: looking('qa'), ux: looking('ux'), code: looking('code'),
    }), { allow: ['Agent'] });
    const heading = '# UX verification\n';
    assert.deepEqual(Object.entries(seen).map(([name, text]) => [name, text.includes(heading)]).sort(),
      [['code', false], ['qa', true], ['ux', false]]);
    assert.doesNotMatch(seen.qa, /\$\{CLAUDE_PLUGIN_ROOT\}/, 'the path of the plugin is filled in');
  });

  it('state text is present again after compaction and after a resume', { skip }, async (t) => {
    const project = setup(t);
    const code = project.ask();
    const states = ({ system }) => system.match(/^State \w+ at \S+$/gm) ?? [];
    const first = await start(t, project, 'hello', [['ok']]);
    assert.equal(states(first).length, 1);
    const again = { configDir: first.configDir, args: ['--resume', first.init.session_id] };

    const compacted = await start(t, project, '/compact', [], again);
    const asked = compacted.requests.map((request) => textsOf(request, 'user').join('\n')).join('\n');
    assert.ok(asked.includes('Keep these names in the summary exactly as they are written. UX Superpowers features in progress: checkout. '
      + `UX Superpowers approval requests that wait for the user: ${code} for structure of checkout.`), asked);

    const next = await start(t, project, 'next', [['ok']], again);
    assert.match(next.user, /MOCK SUMMARY/);
    assert.ok(!next.system.includes(states(first)[0]), 'the state from before the compaction is gone');
    // One of the compaction and one of the resume. Each has a time of its own: a repeated text would be left out.
    assert.equal(new Set(states(next)).size, 2);
    assert.ok(next.system.includes(approve(code)));
  });

  it('Stop tells Claude to go on, and an answer that names the open point ends the turn', { skip }, async (t) => {
    const project = setup(t, { upTo: 'handoff', config: { enforcement: 'block', ui: { include: ['src/**'] } } });
    // Also claims that the work is done, so only the part about the open point can end the turn.
    const open = 'The work is done, but verified is still open.';
    const run = await start(t, project, 'go', [[write(project.at('src/PayForm.tsx'), 'new\n')], ['The work is done.'], [open], ['Not reached.']],
      { allow: ['Write'] });
    assert.equal(run.result, open);
    assert.equal(run.answers('Stop').length, 1);
    assert.match(run.user, /Stop hook feedback:\nThe feature checkout has not passed the checkpoint verified/);
  });

  it('in warn, Stop shows the person a message and the turn ends', { skip }, async (t) => {
    const project = setup(t, { upTo: 'handoff', config: { ui: { include: ['src/**'] } } });
    const run = await start(t, project, 'go', [[write(project.at('src/PayForm.tsx'), 'new\n')], ['The work is done.'], ['Not reached.']],
      { allow: ['Write'] });
    assert.equal(run.result, 'The work is done.');
    assert.match(run.notices.join('\n'), /UX Superpowers: The feature checkout has not passed the checkpoint verified/);
  });

  it('a clear UX prompt gets the hint, and without a project nothing else happens', { skip }, async (t) => {
    const project = prepare(t, makeProject({ 'src/App.tsx': 'x\n' }));
    const run = await start(t, project, 'Redesign the settings screen', [[write(project.at('src/App.tsx'), 'new\n')], ['The work is done.']],
      { allow: ['Write'] });
    assert.equal(project.read('src/App.tsx'), 'new\n');
    assert.match(run.system, /This prompt looks like UX work \(workflow: redesign\), and the skill ux-superpowers:using-ux-superpowers/);
    for (const event of ['SessionStart', 'PreToolUse', 'PostToolUse', 'Stop']) assert.deepEqual(run.answers(event), [], event);
    assert.deepEqual(fs.readdirSync(project.root).sort(), ['.git', 'src']);
  });

  it('project settings turn off the plugin alone, or the hooks of every plugin, and then nothing is recorded', { skip }, async (t) => {
    const [noHooks, noPlugin] = [{ disableAllHooks: true }, { enabledPlugins: { 'ux-superpowers@inline': false } }].map((settings) => {
      const project = setup(t);
      project.write('.claude/settings.json', settings);
      return { project, probe: makeProbe(t) };
    });
    const [hooksOff, pluginOff] = await Promise.all([noHooks, noPlugin].map(({ project, probe }) =>
      start(t, project, approve(project.ask()), [['ok']], { probe })));

    assert.ok(!fs.existsSync(path.join(noHooks.probe.dir, 'log.jsonl')), 'the hooks of the other plugin ran');
    assert.match(hooksOff.user, /the hook did not run and nothing was recorded: say so/);
    assert.equal(noPlugin.probe.read('UserPromptSubmit').length, 1);
    assert.deepEqual(pluginOff.init.slash_commands.filter((name) => name.includes('ux-superpowers')), []);
    for (const { project } of [noHooks, noPlugin]) assert.deepEqual(project.records('decisions'), []);
  });

  it('the plugin works from a folder whose path contains a space', { skip }, async (t) => {
    const plugin = path.join(tempDir(t, 'ux plugin '), 'my copy');
    for (const name of ['.claude-plugin', 'agents', 'commands', 'hooks', 'references', 'schemas', 'scripts', 'skills']) {
      fs.cpSync(path.join(PLUGIN, name), path.join(plugin, name), { recursive: true });
    }
    const project = setup(t);
    // The command that both command files name for the case that the hook did not run.
    const status = (request) => [shell(/run `(node "[^"]+" status)`/.exec(textsOf(request, 'user').join('\n'))[1])];
    const [approved, refused] = await Promise.all([
      start(t, project, approve(project.ask()), [status], { plugin, allow: ['Bash'] }),
      start(t, setup(t), '/ux-superpowers:reject abc234 no', [status], { plugin, allow: ['Bash'] }),
    ]);
    assert.equal(project.records('decisions').length, 1);
    for (const { results } of [approved, refused]) assert.match(results[0].text, /^checkout \(/m);
    assert.match(refused.system, /Nothing was recorded\. The code 'abc234' is already used or unknown/);
  });
});
