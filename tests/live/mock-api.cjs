'use strict';
// Runs the installed Claude Code against a scripted model on localhost. It never uses a
// person's login or the real API: the child gets an environment built from an allowlist,
// the mock as base URL, a dummy key and its own configuration and home folders. Where an
// administrator's settings could overrule that, nothing is run.
// Method: docs/research/13-live-hooks.md and docs/research/live-test-harness/.
const childProcess = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createScope, windowsPowerShell } = require('./run-scope.cjs');

const DUMMY_KEY = 'dummy-local-mock';

// An allowlist, so a credential or provider variable added later cannot leak through.
const INHERITED = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'OS', 'NUMBER_OF_PROCESSORS',
  'PROCESSOR_ARCHITECTURE', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMW6432',
  'COMMONPROGRAMFILES', 'USERNAME', 'USER', 'LOGNAME', 'SHELL', 'TERM', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ',
  'CLAUDE_CODE_GIT_BASH_PATH',
]);

const tempOf = (home) => path.join(home, 'tmp');

// `home` stands in for the person's home folder, where cloud credentials and logins live. makeHome creates it.
function buildEnv({ url, configDir, home, env = process.env }) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) throw new Error(`The base URL must be the mock on 127.0.0.1, not ${url}`);
  const kept = Object.entries(env).filter(([name]) => INHERITED.has(name.toUpperCase()));
  // Windows adds HOMEDRIVE, HOMEPATH and USERPROFILE from the parent when they are left out.
  const drive = path.parse(home).root.replace(/[\\/]$/, '');
  return {
    ...Object.fromEntries(kept),
    HOME: home,
    USERPROFILE: home,
    HOMEDRIVE: drive,
    HOMEPATH: home.slice(drive.length),
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    ANTHROPIC_BASE_URL: url,
    ANTHROPIC_API_KEY: DUMMY_KEY,
    CLAUDE_CONFIG_DIR: configDir,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1',
    // Makes Claude Code ignore provider and base URL variables from settings files.
    CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: '1',
    // Without this, CLAUDE.md files and rules from all folders above the project reach the model. The project can be
    // below the person's home folder, and an own configuration folder or repository does not stop that search.
    CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1',
    NO_PROXY: '127.0.0.1,localhost',
    TEMP: tempOf(home),
    TMP: tempOf(home),
    TMPDIR: tempOf(home),
    // On macOS Claude Code puts its own files in /tmp, whatever TMPDIR says.
    CLAUDE_CODE_TMPDIR: tempOf(home),
  };
}

function makeHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ux-mock-home-'));
  for (const dir of [path.join(home, 'AppData', 'Roaming'), path.join(home, 'AppData', 'Local'), tempOf(home)]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return home;
}

function removeHome(home) {
  try {
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    // A process left by a killed run can still hold the folder; the result matters more.
  }
}

const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;

// An npm install on Windows leaves claude.cmd, which cannot be started without a shell.
// Start what the shim starts instead.
function fromShim(shim) {
  const match = /"%~?dp0%?\\([^"]+)"\s+%\*/.exec(fs.readFileSync(shim, 'utf8'));
  if (!match) return null;
  const target = path.join(path.dirname(shim), ...match[1].split('\\'));
  if (!isFile(target)) return null;
  return /\.[cm]?js$/.test(target) ? { command: process.execPath, prefix: [target] } : { command: target, prefix: [] };
}

function resolveClaude(env = process.env, platform = process.platform) {
  const windows = platform === 'win32';
  const value = Object.entries(env).find(([name]) => name.toUpperCase() === 'PATH')?.[1] || '';
  const names = windows ? ['claude.exe', 'claude.cmd', 'claude.bat'] : ['claude'];
  for (const dir of value.split(windows ? ';' : ':')) {
    if (!path.isAbsolute(dir)) continue;
    for (const name of names) {
      const file = path.join(dir, name);
      if (!isFile(file)) continue;
      const found = /\.(cmd|bat)$/.test(name) ? fromShim(file) : { command: file, prefix: [] };
      if (found) return found;
    }
  }
  return null;
}

// True when the value exists. Throws when that cannot be told. Reads only.
function registryValueExists(hive, key, name) {
  const root = { HKLM: 'LocalMachine', HKCU: 'CurrentUser' }[hive];
  if (!root) throw new Error(`Unknown registry hive ${hive}`);
  // reg.exe gives the same exit code for "missing" and "access denied"; this does not.
  const script = `$ErrorActionPreference='Stop'; $k=[Microsoft.Win32.Registry]::${root}.OpenSubKey('${key}'); `
    + `if ($k -and ($k.GetValueNames() -contains '${name}')) { 'present' } else { 'absent' }`;
  const run = childProcess.spawnSync(windowsPowerShell(), ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8', timeout: 30000, windowsHide: true,
  });
  const answer = (run.stdout || '').trim();
  if (run.status !== 0 || !['present', 'absent'].includes(answer)) {
    throw new Error(`The registry could not be read: ${run.error?.message || run.stderr}`);
  }
  return answer === 'present';
}

const policyCache = new Map();
function claudePolicy(hive) {
  if (!policyCache.has(hive)) policyCache.set(hive, registryValueExists(hive, 'SOFTWARE\\Policies\\ClaudeCode', 'Settings'));
  return policyCache.get(hive);
}

// Where an administrator can set Claude Code up. Its env block can select another provider,
// which a test cannot overrule. Returns the first source present, or null.
// A source that cannot be checked counts as present.
function managedSource({
  platform = process.platform, stat = fs.statSync, policy = claudePolicy, user = os.userInfo().username,
} = {}) {
  const exists = (file) => {
    try {
      stat(file);
      return true;
    } catch (error) {
      return !['ENOENT', 'ENOTDIR'].includes(error.code);
    }
  };
  const folder = {
    win32: 'C:\\Program Files\\ClaudeCode',
    darwin: '/Library/Application Support/ClaudeCode',
  }[platform] || '/etc/claude-code';
  const join = (platform === 'win32' ? path.win32 : path.posix).join;
  const files = ['managed-settings.json', 'managed-settings.d'].map((name) => join(folder, name));
  if (platform === 'darwin') {
    for (const dir of ['', user]) files.push(join('/Library/Managed Preferences', dir, 'com.anthropic.claudecode.plist'));
  }
  const file = files.find(exists);
  if (file) return file;
  if (platform !== 'win32') return null;
  const hive = ['HKLM', 'HKCU'].find((name) => {
    try {
      return policy(name);
    } catch {
      return true;
    }
  });
  return hive ? `${hive}\\SOFTWARE\\Policies\\ClaudeCode` : null;
}

const managedReason = (source) => `Claude Code has managed settings (${source}), which could send a test past the mock`;

function claudeAvailable(env = process.env) {
  const claude = resolveClaude(env);
  if (!claude) return { ok: false, reason: 'Claude Code is not installed: no usable "claude" on PATH' };
  const managed = managedSource();
  if (managed) return { ok: false, reason: managedReason(managed) };
  const home = makeHome();
  const run = childProcess.spawnSync(claude.command, [...claude.prefix, '--version'], {
    env: buildEnv({ url: 'http://127.0.0.1:9', configDir: path.join(home, 'config'), home, env }),
    encoding: 'utf8',
    timeout: 30000,
  });
  removeHome(home);
  const version = /\d+\.\d+\.\d+/.exec(run.stdout || '')?.[0];
  if (run.status !== 0 || !version) {
    return { ok: false, reason: `Claude Code did not start: ${run.error?.message || run.stderr || `exit ${run.status}`}` };
  }
  return { ok: true, version };
}

// The Messages API reply for one scripted turn.
function reply(turn, model, nextId) {
  const content = turn.c.map((part) => (typeof part === 'string'
    ? { type: 'text', text: part }
    : { type: 'tool_use', id: `toolu_mock${nextId()}`, name: part.n, input: part.i }));
  return {
    id: `msg_mock${nextId()}`,
    type: 'message',
    role: 'assistant',
    model,
    content,
    stop_reason: content.some((c) => c.type === 'tool_use') ? 'tool_use' : 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: turn.tokens || 1000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 20 },
  };
}

function send(res, message, stream) {
  if (!stream) {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(message));
    return;
  }
  res.setHeader('content-type', 'text/event-stream');
  const event = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  event('message_start', { message: { ...message, content: [], stop_reason: null } });
  message.content.forEach((block, index) => {
    const text = block.type === 'text';
    event('content_block_start', { index, content_block: text ? { type: 'text', text: '' } : { ...block, input: {} } });
    event('content_block_delta', {
      index,
      delta: text ? { type: 'text_delta', text: block.text } : { type: 'input_json_delta', partial_json: JSON.stringify(block.input) },
    });
    event('content_block_stop', { index });
  });
  event('message_delta', { delta: { stop_reason: message.stop_reason, stop_sequence: null }, usage: message.usage });
  event('message_stop', {});
  res.end();
}

// scenario({b, sys, tools, all, counts}) returns {key, c: [text | {n: tool, i: input}], tokens?}
// or nothing for a plain "ok". It may return a promise. `counts` counts earlier turns by key.
async function startMockApi(scenario) {
  const requests = [];
  const errors = [];
  const counts = {};
  let id = 0;
  const nextId = () => String(++id).padStart(6, '0');
  const json = (res, status, body) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    try {
      req.setEncoding('utf8');
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const route = req.url.split('?')[0];
      if (req.method === 'POST' && route === '/v1/messages/count_tokens') return json(res, 200, { input_tokens: 100 });
      if (req.method !== 'POST' || route !== '/v1/messages') {
        return json(res, 404, { type: 'error', error: { type: 'not_found_error', message: 'mock' } });
      }
      const b = JSON.parse(raw);
      requests.push(b);
      const sys = typeof b.system === 'string' ? b.system : (b.system || []).map((x) => x.text).join('\n');
      const tools = (b.tools || []).map((t) => t.name);
      const turn = (await scenario({ b, sys, tools, all: JSON.stringify(b.messages), counts })) || { key: 'default', c: ['ok'] };
      counts[turn.key] = (counts[turn.key] || 0) + 1;
      send(res, reply(turn, b.model, nextId), b.stream);
    } catch (error) {
      if (!req.complete) return res.destroy(); // Cut off while uploading, as when a run is killed.
      errors.push(error);
      // 400, because Claude Code retries a 500.
      json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: `mock: ${error.message}` } });
    }
  });

  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    errors,
    close: () => new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    }),
  };
}

const samePath = (a, b) => path.relative(a, b) === '';

// Claude Code writes .claude.json into every config folder, so only an account in it counts.
function holdsAccount(file) {
  if (!fs.existsSync(file)) return false;
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    return 'oauthAccount' in state || 'primaryApiKey' in state;
  } catch {
    return true;
  }
}

// Settings files override the environment, so they can undo everything above.
function checkSafeguards({ cwd, configDir, args }) {
  const forbidden = args.find((arg) => /^--(settings|setting-sources)(=|$)/.test(arg));
  if (forbidden) throw new Error(`${forbidden} would override the test safeguards`);
  if (args.includes('--')) throw new Error('"--" in args would turn the arguments after it into prompt text');

  const personal = [path.join(os.homedir(), '.claude'), process.env.CLAUDE_CONFIG_DIR].filter(Boolean);
  if (personal.some((dir) => samePath(dir, configDir)) || fs.existsSync(path.join(configDir, '.credentials.json'))
    || holdsAccount(path.join(configDir, '.claude.json'))) {
    throw new Error(`${configDir} holds a person's configuration; give the run its own config folder`);
  }

  for (const file of [path.join(cwd, '.claude', 'settings.json'), path.join(configDir, 'settings.json')]) {
    if (!fs.existsSync(file)) continue;
    const settings = JSON.parse(fs.readFileSync(file, 'utf8'));
    const env = Object.keys(settings.env || {}).find((name) => /^(ANTHROPIC_|CLAUDE_CODE_USE_|AWS_|GOOGLE_|AZURE_|CLOUD_ML_|VERTEX_|(HTTPS?|ALL|NO)_PROXY$)/i.test(name));
    const key = env ? `env.${env}` : ['apiKeyHelper', 'awsAuthRefresh', 'awsCredentialExport'].find((name) => name in settings);
    if (key) throw new Error(`${file} sets ${key}, which could send the run past the mock`);
  }
}

function parseEvents(stdout) {
  return stdout.split('\n').filter((line) => line.trim()).map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return { type: 'raw', text: line };
    }
  });
}

// Kills only the process started here, never its process group or other claude processes. `onStart` gets its ID.
// `isEnough` is asked again and again, and ends the run as the time limit does.
function run(command, args, options, { timeoutMs, onStart, isEnough = () => false }) {
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    if (child.pid) onStart(child.pid);
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let endedAfter;
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started < timeoutMs && !isEnough()) return;
      timedOut = true;
      endedAfter = Math.min(Date.now() - started, timeoutMs);
      child.kill('SIGKILL');
    }, 100);
    child.on('error', (error) => {
      clearInterval(timer);
      reject(error);
    });
    // Something the child started may still hold the pipes open, which would delay 'close' forever.
    let drain;
    child.on('exit', () => {
      clearInterval(timer);
      drain = setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
      }, 2000);
    });
    child.on('close', (code) => {
      clearTimeout(drain);
      if (timedOut) stderr += `\nkilled after ${endedAfter} ms`;
      resolve({ exitCode: timedOut ? null : code, events: parseEvents(stdout), stderr });
    });
  });
}

// exitCode is null when the run was killed because it exceeded timeoutMs, or because isEnough() became true. The limit
// is only for a run that hangs: on a busy computer, one that takes 10 s alone can take a minute. Whatever Claude Code
// started has ended too.
async function runClaude({ cwd, configDir, prompt, scenario, args = [], timeoutMs = 180_000, isEnough }) {
  cwd = path.resolve(cwd);
  configDir = path.resolve(configDir);
  checkSafeguards({ cwd, configDir, args });
  const claude = resolveClaude();
  if (!claude) throw new Error(claudeAvailable().reason);
  const managed = managedSource();
  if (managed) throw new Error(managedReason(managed));
  fs.mkdirSync(configDir, { recursive: true });

  const home = makeHome();
  let api;
  let scope;
  try {
    // Claude Code runs no command before the first answer, so by then every command belongs to the scope.
    api = await startMockApi(async (request) => {
      await scope.ready;
      return scenario(request);
    });
    const result = await run(claude.command, [
      ...claude.prefix, '-p',
      // WebFetch contacts api.anthropic.com whatever the base URL is. Repeated flags add up.
      '--disallowedTools', 'WebFetch',
      '--setting-sources', 'project', '--strict-mcp-config',
      '--output-format', 'stream-json', '--verbose', '--include-hook-events',
      ...args,
      '--', prompt,
    ], { cwd, env: buildEnv({ url: api.url, configDir, home }) }, { timeoutMs, isEnough, onStart: (pid) => { scope = createScope(pid, home); } });
    if (api.errors.length) throw api.errors[0];
    const turns = result.events.find((event) => event.type === 'result')?.num_turns;
    if (turns > 0 && !api.requests.length) {
      throw new Error(`Claude Code reports ${turns} model turns but the mock received no request: something else answered`);
    }
    return { ...result, requests: api.requests };
  } finally {
    await scope?.close();
    await api?.close();
    removeHome(home);
  }
}

module.exports = { claudeAvailable, startMockApi, runClaude, buildEnv, resolveClaude, managedSource, registryValueExists };
