'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { removeFolder } = require('../helpers.cjs');
const mock = require('./mock-api.cjs');
const { SELECT_NEW, createScope, windowsPowerShell } = require('./run-scope.cjs');

const available = mock.claudeAvailable();
const live = { skip: available.ok ? false : available.reason, timeout: 400_000 }; // Longer than two runs that hang.

function tempDir(t, name = 'ux-mock-') {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), name)));
  t.after(() => removeFolder(dir, 10_000));
  return dir;
}

function workspace(t) {
  const root = tempDir(t);
  const cwd = path.join(root, 'my project é');
  fs.mkdirSync(cwd);
  // Claude Code looks for project skills, agents and commands up to the top of the repository. Without one it would find
  // those in the person's home folder when the folder for temporary files is below it. This does not stop the search for
  // CLAUDE.md files and rules: buildEnv does.
  childProcess.execFileSync('git', ['init', '--quiet'], { cwd });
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
    HOME: 'real-home',
    USERPROFILE: 'real-home',
    APPDATA: 'real-appdata',
    LOCALAPPDATA: 'real-appdata',
    Temp: 'real-temp',
    TMP: 'real-temp',
    TMPDIR: 'real-temp',
    CLAUDE_CODE_TMPDIR: 'real-temp',
    HOMEDRIVE: 'Z:',
    HOMEPATH: 'real-home',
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
  const home = path.join(os.tmpdir(), 'own-home');
  const env = mock.buildEnv({ url: 'http://127.0.0.1:1234', configDir: 'own-config', home, env: inherited });
  const drive = path.parse(home).root.replace(/[\\/]$/, '');
  assert.deepEqual(env, {
    Path: 'some-path',
    HOME: home,
    USERPROFILE: home,
    HOMEDRIVE: drive,
    HOMEPATH: home.slice(drive.length),
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    ANTHROPIC_BASE_URL: 'http://127.0.0.1:1234',
    ANTHROPIC_API_KEY: 'dummy-local-mock',
    CLAUDE_CONFIG_DIR: 'own-config',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1',
    CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: '1',
    CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1',
    NO_PROXY: '127.0.0.1,localhost',
    TEMP: path.join(home, 'tmp'),
    TMP: path.join(home, 'tmp'),
    TMPDIR: path.join(home, 'tmp'),
    CLAUDE_CODE_TMPDIR: path.join(home, 'tmp'),
  });
});

test('the base URL must be the local mock', () => {
  for (const url of ['https://api.anthropic.com', 'http://127.0.0.1.example:80', undefined]) {
    assert.throws(() => mock.buildEnv({ url, configDir: 'own-config', home: os.tmpdir(), env: {} }), /127\.0\.0\.1/);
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
  await assert.rejects(run({ args: ['--'] }), /"--"/);

  const account = path.join(root, 'account');
  fs.mkdirSync(account);
  for (const content of ['{"oauthAccount":{}}', '{"primaryApiKey":"x"}', 'not json']) {
    fs.writeFileSync(path.join(account, '.claude.json'), content);
    await assert.rejects(run({ configDir: account }), /own config folder/);
  }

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

const notFound = () => { throw Object.assign(new Error('missing'), { code: 'ENOENT' }); };
const only = (wanted) => (file) => (file === wanted ? {} : notFound());

test('a managed settings source is found on every platform', () => {
  const managed = (platform, extra) => mock.managedSource({ platform, stat: notFound, policy: () => false, user: 'sam', ...extra });
  const files = {
    win32: ['C:\\Program Files\\ClaudeCode\\managed-settings.json', 'C:\\Program Files\\ClaudeCode\\managed-settings.d'],
    darwin: [
      '/Library/Application Support/ClaudeCode/managed-settings.json',
      '/Library/Application Support/ClaudeCode/managed-settings.d',
      '/Library/Managed Preferences/com.anthropic.claudecode.plist',
      '/Library/Managed Preferences/sam/com.anthropic.claudecode.plist',
    ],
    linux: ['/etc/claude-code/managed-settings.json', '/etc/claude-code/managed-settings.d'],
  };
  for (const [platform, list] of Object.entries(files)) {
    assert.equal(managed(platform), null);
    for (const file of list) assert.equal(managed(platform, { stat: only(file) }), file);
    const denied = () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); };
    assert.equal(managed(platform, { stat: denied }), list[0]);
  }
  for (const hive of ['HKLM', 'HKCU']) {
    const where = `${hive}\\SOFTWARE\\Policies\\ClaudeCode`;
    assert.equal(managed('win32', { policy: (h) => h === hive }), where);
    assert.equal(managed('win32', { policy: (h) => { if (h === hive) throw new Error('no'); return false; } }), where);
  }
});

test('the registry check tells a present value from a missing one', { skip: process.platform !== 'win32' && 'Windows only' }, () => {
  const key = 'SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion';
  assert.equal(mock.registryValueExists('HKLM', key, 'ProductName'), true);
  assert.equal(mock.registryValueExists('HKLM', key, 'NoSuchValue'), false);
  assert.equal(mock.registryValueExists('HKCU', 'SOFTWARE\\NoSuchKey-ux-mock', 'Settings'), false);
  assert.throws(() => mock.registryValueExists('NOPE', key, 'ProductName'));
});

test('a managed settings source stops runs, with a reason to skip', { skip: live.skip }, async (t) => {
  const { cwd, configDir } = workspace(t);
  const stat = fs.statSync;
  t.mock.method(fs, 'statSync', (file, options) => (String(file).endsWith('managed-settings.json') ? {} : stat(file, options)));
  const spawn = t.mock.method(childProcess, 'spawn');

  const result = mock.claudeAvailable();
  assert.equal(result.ok, false);
  assert.match(result.reason, /managed settings.*managed-settings\.json/);
  await assert.rejects(mock.runClaude({ cwd, configDir, prompt: 'hi', scenario: () => null }), /managed settings/);
  assert.equal(spawn.mock.callCount(), 0);
});

test('a request that is cut off is not a scenario error', async (t) => {
  const api = await mock.startMockApi(() => null);
  t.after(() => api.close());
  await new Promise((resolve) => {
    const req = http.request(`${api.url}/v1/messages`, { method: 'POST', headers: { 'content-length': 1000 } });
    req.on('error', () => {});
    req.on('close', resolve);
    req.write('{"model":', () => setTimeout(() => req.destroy(), 100));
  });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.deepEqual(api.errors, []);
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

test('a process that was started before the scope was ready ends with it too', async (t) => {
  // Claude Code starts git at once, and on a busy computer that can still run when the time limit ends the run.
  // `detached`, because Node ends its other children with itself on Windows. Claude Code does not.
  const home = tempDir(t);
  const script = "const { spawn } = require('node:child_process');"
    + "console.log(spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', detached: true }).pid); setTimeout(() => {}, 60000);";
  const parent = childProcess.spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, HOME: home } });
  const pid = Number(await new Promise((resolve) => parent.stdout.once('data', resolve)));
  const scope = createScope(parent.pid, home);
  await scope.ready;
  parent.kill('SIGKILL');
  await scope.close();
  await new Promise((resolve) => setTimeout(resolve, 500));
  try {
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  } finally {
    try { process.kill(pid); } catch { /* It has ended, as it should. */ }
  }
});

test('a process whose parent had the ID of a process of the run is not part of it', { skip: process.platform !== 'win32' }, () => {
  // 50 was started by another program with the ID 20. That one ended, and then a git of the run got the ID.
  const script = `
    $ErrorActionPreference = 'Stop'
    function New-Entry($id, $parent, $seconds) {
      [pscustomobject]@{ ProcessId = $id; ParentProcessId = $parent; CreationDate = ([DateTime]'2026-12-29T10:00:00').AddSeconds($seconds) }
    }
    ${SELECT_NEW}
    $root = New-Entry 100 1 0
    $all = @($root, (New-Entry 50 20 1), (New-Entry 20 100 2), (New-Entry 30 20 2), (New-Entry 40 100 -1), (New-Entry 60 7 3))
    $open = @{ 100 = $root }
    foreach ($round in 1..3) { foreach ($item in @(Select-New $all $open)) { $open[[int]$item.ProcessId] = $item } }
    ($open.Keys | Sort-Object) -join ' '`;
  const { stdout, stderr } = childProcess.spawnSync(windowsPowerShell(), ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
  assert.equal(stdout.trim(), '20 30 100', stderr);
});

test('a process that somebody else started does not end with a run', { skip: process.platform !== 'win32' }, async (t) => {
  // As when Claude Code has ended at once and Windows has given its ID to another process.
  const script = "const { spawn } = require('node:child_process');"
    + "console.log(spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' }).pid); setTimeout(() => {}, 60000);";
  const parent = childProcess.spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'ignore'] });
  const pid = Number(await new Promise((resolve) => parent.stdout.once('data', resolve)));
  t.after(() => { for (const id of [pid, parent.pid]) process.kill(id); });
  const warn = t.mock.method(console, 'warn', () => {});
  const scope = createScope(pid, '');
  await scope.ready;
  await scope.close();
  assert.match(String(warn.mock.calls[0]?.arguments[0]), /not one that these tests started/);
  assert.ok(process.kill(pid, 0));
});

test('a shell command ends with the run that started it, whether the run is killed or done', live, async (t) => {
  // Without that these would write for a minute: one below two more shells, and one whose shell has ended.
  const beat = (name) => `node -e "setInterval(() => require('node:fs').appendFileSync('${name}', '.'), 100); setTimeout(process.exit, 60000)"`;
  const hasAll = (cwd, names) => names.every((name) => fs.existsSync(path.join(cwd, name)));
  const runBeats = async (script, names) => {
    const { cwd, configDir } = workspace(t);
    fs.writeFileSync(path.join(cwd, 'inner.sh'), `${beat('chain.txt')}\necho done\n`);
    fs.writeFileSync(path.join(cwd, 'beat.sh'), script);
    const scenario = ({ tools, counts }) => (tools.includes('Bash')
      ? { key: 'main', c: counts.main ? ['Done.'] : [{ n: 'Bash', i: { command: 'sh beat.sh', description: 'Write until stopped' } }] }
      : null);
    const isEnough = names && (() => hasAll(cwd, names));
    const run = await mock.runClaude({ cwd, configDir, prompt: 'go', scenario, args: ['--allowedTools', 'Bash'], isEnough });
    const sizes = () => fs.readdirSync(cwd).filter((name) => name.endsWith('.txt')).map((name) => fs.statSync(path.join(cwd, name)).size);
    const before = sizes();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.deepEqual(sizes(), before);
    return { ...run, files: before.length };
  };
  const inBackground = `(${beat('behind.txt')} > /dev/null 2>&1 &)\n`;
  const killed = await runBeats(`${inBackground}bash -c "sh inner.sh; echo done"\n`, ['behind.txt', 'chain.txt']);
  assert.deepEqual([killed.exitCode, killed.files], [null, 2]);
  const done = await runBeats(`${inBackground}while [ ! -e behind.txt ]; do sleep 0.2; done\n`);
  assert.deepEqual([done.exitCode, done.files], [0, 1]);
});

const userText = (requests) => requests.flatMap((r) => r.messages).filter((m) => m.role === 'user')
  .flatMap((m) => [].concat(m.content)).map((c) => (typeof c === 'string' ? c : c.text || ''));

// Writes a project setting after the harness has checked the folder, as a source it cannot read would.
async function redirected(t, { protect }) {
  const { cwd, configDir } = workspace(t);
  const second = await mock.startMockApi(() => ({ key: 'second', c: ['FROM-SECOND'] }));
  t.after(() => second.close());
  const spawn = childProcess.spawn;
  t.mock.method(childProcess, 'spawn', (command, args, options) => {
    fs.mkdirSync(path.join(cwd, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(cwd, '.claude', 'settings.json'), JSON.stringify({ env: { ANTHROPIC_BASE_URL: second.url } }));
    const env = { ...options.env };
    if (!protect) delete env.CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST;
    return spawn(command, args, { ...options, env });
  });
  const running = mock.runClaude({ cwd, configDir, prompt: 'hi', scenario: () => ({ key: 'main', c: ['FROM-MOCK'] }) });
  return { running, second };
}

test('a settings file cannot move a run off the mock', live, async (t) => {
  const { running, second } = await redirected(t, { protect: true });
  const run = await running;
  assert.equal(run.events.find((e) => e.type === 'result').result, 'FROM-MOCK');
  assert.ok(run.requests.length > 0);
  assert.equal(second.requests.length, 0);
});

test('a run that was answered by something else than the mock is rejected', live, async (t) => {
  const { running, second } = await redirected(t, { protect: false });
  await assert.rejects(running, /mock received no request/);
  assert.ok(second.requests.length > 0);
});

test('a prompt starting with - arrives as text', live, async (t) => {
  const { cwd, configDir } = workspace(t);
  const prompt = '--settings {"x":1} é';
  const run = await mock.runClaude({ cwd, configDir, prompt, args: ['--allowedTools', 'Bash'], scenario: () => null });
  assert.equal(run.exitCode, 0, run.stderr);
  assert.ok(userText(run.requests).includes(prompt), userText(run.requests).join('\n---\n'));
});

test('WebFetch is off, along with what the caller disallows, and a config folder can be reused', live, async (t) => {
  const { cwd, configDir } = workspace(t);
  const options = { cwd, configDir, prompt: 'hi', scenario: () => null, args: ['--disallowedTools', 'Write'] };
  for (let turn = 0; turn < 2; turn += 1) {
    const run = await mock.runClaude(options);
    const { tools } = run.events.find((e) => e.type === 'system' && e.subtype === 'init');
    assert.ok(tools.includes('Bash'));
    assert.ok(!tools.includes('WebFetch'), 'WebFetch is offered');
    assert.ok(!tools.includes('Write'), 'Write is offered');
  }
});

test('Claude Code and its shell see a temporary home folder', live, async (t) => {
  const { cwd, configDir } = workspace(t);
  const command = 'echo "home=$HOME|$USERPROFILE|$APPDATA|$LOCALAPPDATA|$HOMEPATH"';
  const scenario = ({ tools, counts }) => (tools.includes('Bash')
    ? { key: 'main', c: counts.main ? ['Done.'] : [{ n: 'Bash', i: { command, description: 'Print the home folder' } }] }
    : null);
  const run = await mock.runClaude({ cwd, configDir, prompt: 'go', scenario, args: ['--allowedTools', 'Bash'] });
  const results = run.requests.at(-1).messages.flatMap((m) => [].concat(m.content)).filter((c) => c.type === 'tool_result');
  const line = JSON.stringify(results);
  assert.match(line, /home=[^"]*ux-mock-home-/);
  for (const part of line.split('home=')[1].split('|')) assert.match(part, /ux-mock-home-/, line);
});

test('instructions in the folders above the project do not reach the model', live, async (t) => {
  // The folder above the project stands in for the person's home folder.
  const { root, cwd, configDir } = workspace(t);
  const files = { 'CLAUDE.md': 'MARKER-ONE', '.claude/CLAUDE.md': 'MARKER-TWO', '.claude/rules/own.md': 'MARKER-THREE' };
  fs.mkdirSync(path.join(root, '.claude', 'rules'), { recursive: true });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(root, name), `${text}\n`);

  const run = await mock.runClaude({ cwd, configDir, prompt: 'hi', scenario: () => null });

  assert.equal(run.exitCode, 0, run.stderr);
  assert.ok(run.requests.length > 0);
  const sent = JSON.stringify(run.requests);
  assert.deepEqual(Object.values(files).filter((text) => sent.includes(text)), []);
});

test('a run and the version check leave nothing in the folder for temporary files', live, async (t) => {
  const { cwd, configDir } = workspace(t);
  // Stands in for the person's own, where other programs write at the same time.
  const temp = tempDir(t);
  const saved = { ...process.env };
  t.after(() => {
    for (const name of ['TEMP', 'TMP', 'TMPDIR']) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  });
  for (const name of ['TEMP', 'TMP', 'TMPDIR']) process.env[name] = temp;
  assert.equal(fs.realpathSync(os.tmpdir()), temp);

  assert.equal(mock.claudeAvailable().ok, true);
  assert.deepEqual(fs.readdirSync(temp), []);
  const run = await mock.runClaude({ cwd, configDir, prompt: 'go', scenario: oneToolCall, args: ['--allowedTools', 'Bash'] });
  assert.match(JSON.stringify(run.requests.at(-1).messages), /tool_result.*mock-42/);
  assert.deepEqual(fs.readdirSync(temp, { recursive: true }), []);
});
