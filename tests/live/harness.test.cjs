'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const mock = require('./mock-api.cjs');

const available = mock.claudeAvailable();
const live = { skip: available.ok ? false : available.reason, timeout: 120000 };

function tempDir(t, name = 'ux-mock-') {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), name)));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  return dir;
}

function workspace(t) {
  const root = tempDir(t);
  const cwd = path.join(root, 'my project é');
  fs.mkdirSync(cwd);
  return { root, cwd, configDir: path.join(root, 'config') };
}

function post(url, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method: 'POST' }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, text }));
    });
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });
}

test('the environment points only at the mock and drops inherited credentials and providers', () => {
  const inherited = {
    Path: 'some-path',
    HOME: 'some-home',
    ANTHROPIC_API_KEY: 'real-key',
    ANTHROPIC_AUTH_TOKEN: 'real-token',
    anthropic_base_url: 'https://elsewhere.example',
    ANTHROPIC_BEDROCK_BASE_URL: 'https://elsewhere.example',
    ANTHROPIC_CUSTOM_HEADERS: 'Authorization: real',
    CLAUDE_CODE_USE_BEDROCK: '1',
    CLAUDE_CODE_USE_VERTEX: '1',
    CLAUDE_CODE_USE_FOUNDRY: '1',
    CLAUDE_CODE_OAUTH_TOKEN: 'real-oauth',
    CLAUDE_CONFIG_DIR: 'real-config',
    CLAUDE_CODE_SESSION_ID: 'parent',
    CLAUDECODE: '1',
    AWS_BEARER_TOKEN_BEDROCK: 'real',
    AWS_PROFILE: 'real',
    GOOGLE_APPLICATION_CREDENTIALS: 'real',
    AZURE_CLIENT_SECRET: 'real',
    HTTPS_PROXY: 'http://proxy.example',
    http_proxy: 'http://proxy.example',
    NODE_OPTIONS: '--require=elsewhere',
    SOME_FUTURE_PROVIDER_TOKEN: 'real',
  };
  const env = mock.buildEnv({ url: 'http://127.0.0.1:1234', configDir: 'own-config', env: inherited });
  assert.deepEqual(env, {
    Path: 'some-path',
    HOME: 'some-home',
    ANTHROPIC_BASE_URL: 'http://127.0.0.1:1234',
    ANTHROPIC_API_KEY: 'dummy-local-mock',
    CLAUDE_CONFIG_DIR: 'own-config',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    NO_PROXY: '127.0.0.1,localhost',
  });
});

test('the base URL must be the local mock', () => {
  for (const url of ['https://api.anthropic.com', 'http://127.0.0.1.example:80', undefined]) {
    assert.throws(() => mock.buildEnv({ url, configDir: 'own-config', env: {} }), /127\.0\.0\.1/);
  }
});

test('runClaude refuses anything that could override the safeguards', async (t) => {
  const { root, cwd, configDir } = workspace(t);
  const run = (extra) => mock.runClaude({ cwd, configDir, prompt: 'hi', scenario: () => null, ...extra });

  await assert.rejects(run({ args: ['--settings', '{}'] }), /--settings/);
  await assert.rejects(run({ args: ['--setting-sources=user'] }), /--setting-sources/);
  await assert.rejects(run({ configDir: path.join(os.homedir(), '.claude') }), /own config folder/);

  const loggedIn = path.join(root, 'logged-in');
  fs.mkdirSync(loggedIn);
  fs.writeFileSync(path.join(loggedIn, '.credentials.json'), '{}');
  await assert.rejects(run({ configDir: loggedIn }), /own config folder/);

  fs.mkdirSync(path.join(cwd, '.claude'));
  const settings = path.join(cwd, '.claude', 'settings.json');
  for (const unsafe of [{ env: { ANTHROPIC_BASE_URL: 'x' } }, { env: { CLAUDE_CODE_USE_VERTEX: '1' } }, { apiKeyHelper: 'x' }]) {
    fs.writeFileSync(settings, JSON.stringify(unsafe));
    await assert.rejects(run(), /settings\.json/);
  }
});

test('claude is found as an .exe, or behind a .cmd shim without a shell', (t) => {
  const bin = tempDir(t);
  const resolve = () => mock.resolveClaude({ Path: bin }, 'win32');
  assert.equal(resolve(), null);

  const shim = (target) => fs.writeFileSync(path.join(bin, 'claude.cmd'),
    `@ECHO off\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n)\r\n"%_prog%"  "%dp0%\\${target}" %*\r\n`);
  const pkg = path.join(bin, 'node_modules', 'pkg');
  fs.mkdirSync(pkg, { recursive: true });

  fs.writeFileSync(path.join(pkg, 'cli.js'), '');
  shim('node_modules\\pkg\\cli.js');
  assert.deepEqual(resolve(), { command: process.execPath, prefix: [path.join(pkg, 'cli.js')] });

  fs.writeFileSync(path.join(pkg, 'claude.exe'), '');
  shim('node_modules\\pkg\\claude.exe');
  assert.deepEqual(resolve(), { command: path.join(pkg, 'claude.exe'), prefix: [] });

  fs.writeFileSync(path.join(bin, 'claude.exe'), '');
  assert.deepEqual(resolve(), { command: path.join(bin, 'claude.exe'), prefix: [] });
});

test('a missing Claude Code is reported with a reason', (t) => {
  const result = mock.claudeAvailable({ PATH: tempDir(t) });
  assert.equal(result.ok, false);
  assert.match(result.reason, /Claude Code is not installed/);
});

test('the mock records request bodies and reports a failing scenario', async (t) => {
  const api = await mock.startMockApi(({ counts }) => {
    if (counts.main) throw new Error('boom');
    return { key: 'main', c: ['hello', { n: 'Bash', i: { command: 'x' } }], tokens: 42 };
  });
  t.after(() => api.close());
  assert.match(api.url, /^http:\/\/127\.0\.0\.1:\d+$/);

  const body = { model: 'm', messages: [{ role: 'user', content: 'é' }] };
  const first = JSON.parse((await post(`${api.url}/v1/messages`, body)).text);
  assert.equal(first.stop_reason, 'tool_use');
  assert.equal(first.usage.input_tokens, 42);
  assert.deepEqual(first.content.map((c) => c.type), ['text', 'tool_use']);
  assert.deepEqual(api.requests, [body]);

  assert.equal((await post(`${api.url}/v1/messages`, body)).status, 400);
  assert.match(api.errors[0].message, /boom/);
});

const oneToolCall = ({ tools, counts }) => {
  if (!tools.includes('Bash')) return { key: 'aux', c: ['aux'] };
  return { key: 'main', c: counts.main ? ['Done.'] : [{ n: 'Bash', i: { command: 'echo mock-$((6*7))', description: 'Print a marker' } }] };
};

test('one tool call then a final answer, in a folder with a space in its name', live, async (t) => {
  const { cwd, configDir } = workspace(t);
  const run = await mock.runClaude({ cwd, configDir, prompt: 'say hello', scenario: oneToolCall, args: ['--allowedTools', 'Bash'] });

  assert.equal(run.exitCode, 0, run.stderr);
  const init = run.events.find((e) => e.type === 'system' && e.subtype === 'init');
  assert.equal(path.resolve(init.cwd), cwd);
  const result = run.events.find((e) => e.type === 'result');
  assert.equal(result.result, 'Done.');
  assert.match(JSON.stringify(run.requests.at(-1).messages), /tool_result.*mock-42/);
});

test('the text of a prompt that starts with / arrives unchanged', live, async (t) => {
  const { cwd, configDir } = workspace(t);
  const commands = path.join(cwd, '.claude', 'commands');
  fs.mkdirSync(commands, { recursive: true });
  fs.writeFileSync(path.join(commands, 'echo-args.md'), 'ARGS<$ARGUMENTS>\n');
  const text = '/usr/local é ü "two words" 100% & | ^ $HOME';

  const run = await mock.runClaude({ cwd, configDir, prompt: `/echo-args ${text}`, scenario: () => ({ key: 'main', c: ['ok'] }) });

  assert.equal(run.exitCode, 0, run.stderr);
  const sent = run.requests.flatMap((r) => r.messages).flatMap((m) => [].concat(m.content)).map((c) => (typeof c === 'string' ? c : c.text || ''));
  assert.ok(sent.some((s) => s.includes(`ARGS<${text}>`)), sent.join('\n---\n'));
});

test('the timeout ends the process that was started', live, async (t) => {
  const { cwd, configDir } = workspace(t);
  const spawn = t.mock.method(childProcess, 'spawn');

  const run = await mock.runClaude({ cwd, configDir, prompt: 'wait', scenario: () => new Promise(() => {}), timeoutMs: 8000 });

  assert.equal(run.exitCode, null);
  assert.match(run.stderr, /killed after 8000 ms/);
  assert.equal(spawn.mock.callCount(), 1);
  assert.throws(() => process.kill(spawn.mock.calls[0].result.pid, 0), { code: 'ESRCH' });
});
