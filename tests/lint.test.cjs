'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { DESIGNED } = require('../scripts/lib/gates.cjs');
const { MAX_TEXT_BYTES, describeProblem, lint } = require('../scripts/lib/lint.cjs');
const { decideByHuman } = require('../scripts/lib/requests.cjs');
const { ALL_STATES, makeNode, nodesFile } = require('./helpers.cjs');
const { setup, has } = require('./derive-helpers.cjs');

const REPO = path.join(__dirname, '..');
const SCREEN = 'SCR-pay-aaaa';

function tempFolder(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ux lint '));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
}

/** A folder with these rule files, given as {name: source}. */
function ruleFolder(t, files) {
  const folder = tempFolder(t);
  for (const [name, source] of Object.entries(files)) fs.writeFileSync(path.join(folder, name), source);
  return folder;
}

// These tests are about lint itself, so they never use the folder of real rules: a new rule there must break none of them.
const noRules = (t) => ruleFolder(t, {});
const statesRule = (t) =>
  ruleFolder(t, { 'states.cjs': `module.exports = require(${JSON.stringify(path.join(REPO, 'scripts/lib/lint/states.cjs'))});` });

/** A copy of the plugin whose folder of rules a test may change. It has only the rule about states. */
function copyPlugin(t) {
  const plugin = tempFolder(t);
  for (const name of ['scripts', 'schemas', 'references']) fs.cpSync(path.join(REPO, name), path.join(plugin, name), { recursive: true });
  const rules = path.join(plugin, 'scripts/lib/lint');
  for (const name of fs.readdirSync(rules)) if (name !== 'states.cjs') fs.rmSync(path.join(rules, name));
  return { plugin, rules };
}

const run = (cwd, args, plugin = REPO) =>
  spawnSync(process.execPath, [path.join(plugin, 'scripts/ux.cjs'), ...args], { cwd, encoding: 'utf8' });

const setStates = (f, states) => f.editNode('screens.json', SCREEN, { states });
const messagesOf = (problems) => problems.map(({ message }) => message);

// ---- The states of a screen

test('a screen without one of the states keeps structure from passing', (t) => {
  const f = setup(t);
  assert.equal(f.checkpoint('structure').status, 'awaiting-approval');
  const { offline, ...rest } = ALL_STATES;
  setStates(f, rest);
  assert.match(f.checkpoint('structure').missing.join('\n'), /SCR-pay-aaaa.*offline/);
  f.passUpTo('structure');
  const { status, gates, needs } = f.checkpoint('structure');
  assert.equal(status, 'open');
  assert.equal(gates.G2, false);
  assert.deepEqual(needs.map(({ kind, id }) => [kind, id]), [['requirement', SCREEN]]);

  setStates(f, { ...rest, offline });
  f.decide('checkout', 'structure');
  assert.equal(f.checkpoint('structure').status, 'passed');
});

test('an empty text or reason, or anything else that says nothing, does not count', (t) => {
  const f = setup(t);
  for (const offline of ['', ' \n', '\u200b', null, 3, [], ['Offline'], {}, { notApplicable: ' ' }, { notApplicable: true },
    { reason: 'x' }, { notApplicable: 'Never offline', text: 'Offline' }]) {
    setStates(f, { ...ALL_STATES, offline });
    has(f.checkpoint('structure').missing, /SCR-pay-aaaa.*offline/);
  }
});

test('a screen without a usable list of states is told all of them', (t) => {
  const f = setup(t);
  for (const states of [undefined, null, 'default', ['default', 'loading']]) {
    setStates(f, states);
    has(f.checkpoint('structure').missing, /SCR-pay-aaaa/, ...Object.keys(ALL_STATES).map((name) => new RegExp(name)));
  }
});

test('an unknown state is an error, and the message lists the names', (t) => {
  const f = setup(t);
  setStates(f, { ...ALL_STATES, 'partly available': 'Names the items that are sold out' });
  has(f.checkpoint('structure').missing, /SCR-pay-aaaa.*"partly available"/, ...Object.keys(ALL_STATES).map((name) => new RegExp(name)));
});

test('lint and the checkpoint say the same about the states, in every type of work', (t) => {
  const broken = { ...ALL_STATES, offline: ' ', busy: 'x' };
  const folder = statesRule(t);
  for (const changeType of [...DESIGNED, 'bugfix', 'audit']) {
    const f = setup(t, { changeType });
    assert.deepEqual(lint(f.root, 'checkout', { folder }), [], changeType);
    f.addNodes('screens.json', [makeNode('SCR-done-aaaa', ['FLOW-pay-aaaa'])]);
    setStates(f, broken);
    const problems = lint(f.root, 'checkout', { folder });
    const needs = f.checkpoint('structure').needs.filter(({ kind }) => kind === 'requirement');
    assert.deepEqual(problems.map(({ id, file, message }) => `${id} in ${file} ${message}`), messagesOf(needs), changeType);
    assert.equal(problems.length, DESIGNED.includes(changeType) ? 1 : 0, changeType);
    for (const { rule, severity } of problems) assert.deepEqual([rule, severity], ['states', 'error']);
  }
});

// ---- Rules

test('a rule file that throws is reported as a problem and stops no other rule', (t) => {
  const f = setup(t);
  const problem = `{ rule: 'last', id: null, file: null, message: 'seen', severity: 'note' }`;
  const folder = ruleFolder(t, {
    'a-throws.cjs': `module.exports = { rule: 'fragile', check() { throw new Error('no such field'); } };`,
    'b-syntax.cjs': 'module.exports = {',
    'c-empty.cjs': 'module.exports = {};',
    'd-forgets.cjs': `module.exports = { rule: 'forgetful', check() {} };`,
    'e-last.cjs': `module.exports = { rule: 'last', check: () => [${problem}] };`,
    'notes.md': 'Not a rule.',
  });
  const problems = lint(f.root, 'checkout', { folder });
  assert.deepEqual(problems.map(({ rule, severity }) => [rule, severity]),
    [['fragile', 'error'], ['b-syntax', 'error'], ['c-empty', 'error'], ['forgetful', 'error'], ['last', 'note']]);
  assert.match(problems[0].message, /could not run.*no such field/);
});

test('a problem that cannot be used becomes an error of its rule, and the other problems stay', (t) => {
  const f = setup(t);
  const good = { id: SCREEN, file: 'a.json', line: 3, message: 'good', severity: 'note' };
  const { id, file, line, message, severity, ...none } = good;
  const bad = [
    'undefined', 'null', '"text"', '[]', ...[
      none, { ...good, severity: 'Error' }, { ...good, severity: undefined }, { ...good, message: ' ' }, { ...good, message: 3 },
      { ...good, id: 3 }, { file, line, message, severity }, { ...good, file: '' }, { ...good, file: ['a.json'] },
      { ...good, line: 0 }, { ...good, line: '3' }, { ...good, line: 1.5 }, { ...good, file: null },
    ].map((problem) => JSON.stringify(problem)),
  ];
  for (const source of bad) {
    const folder = ruleFolder(t, { 'r.cjs': `module.exports = { rule: 'sloppy', check: () => [${source}, ${JSON.stringify(good)}] };` });
    const [first, second, ...more] = lint(f.root, 'checkout', { folder });
    assert.deepEqual([first.rule, first.severity, first.id, first.file, first.line], ['sloppy', 'error', null, null, null], source);
    assert.match(first.message, /cannot be used/, source);
    assert.deepEqual([second, more], [{ rule: 'sloppy', ...good }, []], source);
  }
});

test('the name of a rule comes from its file, not from its problems, and a line is optional', (t) => {
  const f = setup(t);
  const problem = `{ rule: 'other', id: null, file: null, message: 'x', severity: 'error', extra: 1 }`;
  const folder = ruleFolder(t, {
    'named.cjs': `module.exports = { rule: 'right', check: () => [${problem}] };`,
    'unnamed.cjs': `module.exports = { rule: ' ', check: () => [${problem}] };`,
    'text.cjs': `module.exports = { rule: 'text', check: () => 'ab' };`,
  });
  const rest = { id: null, file: null, line: null, message: 'x', severity: 'error' };
  const [right, text, unnamed, ...more] = lint(f.root, 'checkout', { folder });
  assert.deepEqual([right, unnamed, more], [{ rule: 'right', ...rest }, { rule: 'unnamed', ...rest }, []]);
  assert.match(text.message, /could not run.*list/);
});

test('a rule that fails names no place on this computer', (t) => {
  const f = setup(t);
  const outside = path.join(tempFolder(t), 'none.txt');
  const folder = ruleFolder(t, {
    'a-inside.cjs': `module.exports = { rule: 'a', check: ({ root }) => require('fs').readFileSync(require('path').join(root, 'src', 'none.txt')) };`,
    'b-outside.cjs': `module.exports = { rule: 'b', check: () => require('fs').readFileSync(${JSON.stringify(outside)}) };`,
    'c-own.cjs': `module.exports = { rule: 'c', check: ({ root }) => { throw new Error('bad: ' + root + '/src/x.css in ' + root); } };`,
    'd-odd.cjs': `module.exports = { rule: 'd', check: () => { throw Object.create(null); } };`,
  });
  const messages = messagesOf(lint(f.root, 'checkout', { folder }));
  assert.equal(messages.length, 4);
  assert.match(messages[0], /ENOENT.*src\/none\.txt/);
  assert.match(messages[1], /ENOENT.*none\.txt/);
  assert.match(messages[2], /bad: src\/x\.css in \.$/);
  for (const message of messages) assert.doesNotMatch(message.replaceAll('\\', '/'), /[a-z]:\/|\/ux |'\//i);
});

/** What a rule gets in a run for this feature or for "project". */
function contextOf(t, f, slug = 'checkout') {
  const folder = ruleFolder(t, { 'spy.cjs': `module.exports = { rule: 'spy', check(context) { globalThis.seenByRule = context; return []; } };` });
  assert.deepEqual(lint(f.root, slug, { folder }), []);
  const { seenByRule } = globalThis;
  delete globalThis.seenByRule;
  return seenByRule;
}

test('a rule gets the feature, its nodes and those of the project, and the config', (t) => {
  const f = setup(t);
  const seen = contextOf(t, f);
  assert.deepEqual([seen.root, seen.slug, seen.changeType], [f.root, 'checkout', 'feature']);
  assert.deepEqual([seen.feature.sources, seen.feature.documents.length], [['src/**'], 2]);
  assert.ok(seen.nodes.has(SCREEN) && seen.nodes.has('CMP-button-aaaa'));
  assert.equal(seen.config.enforcement, 'warn');

  const shared = contextOf(t, f, 'project');
  assert.deepEqual([shared.slug, shared.changeType, shared.feature], ['project', 'project', null]);
  assert.ok(shared.nodes.has('CMP-button-aaaa') && !shared.nodes.has(SCREEN));
});

test('readText gives plain text with LF, and null for anything that is no text of the project', (t) => {
  const f = setup(t);
  f.write('src/windows.css', '\uFEFFa {\r\n}\r\n');
  f.write('src/picture.png', Buffer.from([0x89, 0x50, 0x00, 0x01]));
  f.write('src/large.css', 'x'.repeat(MAX_TEXT_BYTES));
  f.write('src/too-large.css', 'x'.repeat(MAX_TEXT_BYTES + 1));
  const elsewhere = tempFolder(t);
  fs.writeFileSync(path.join(elsewhere, 'secret.css'), 'secret');
  fs.symlinkSync(elsewhere, path.join(f.root, 'linked'), 'junction');
  fs.symlinkSync(path.join(f.root, 'src'), path.join(f.root, 'app'), 'junction');

  const { readText } = contextOf(t, f);
  assert.equal(readText('prototype/pay.html'), '<form>Pay</form>\n');
  assert.equal(readText('src/windows.css'), 'a {\n}\n');
  assert.equal(readText('src/large.css').length, MAX_TEXT_BYTES);
  assert.equal(MAX_TEXT_BYTES, 5 * 1024 * 1024);
  assert.equal(readText('app/windows.css'), 'a {\n}\n');
  for (const rel of ['src/picture.png', 'src/too-large.css', 'none.css', 'src', 'linked/secret.css', '', undefined,
    path.relative(f.root, path.join(elsewhere, 'secret.css')), path.join(f.root, 'src/windows.css')]) {
    assert.equal(readText(rel), null, String(rel));
  }
});

test('readText reads a file once in a run, however its path is written', (t) => {
  const f = setup(t);
  const { readText } = contextOf(t, f);
  const before = readText('src/PayForm.tsx');
  f.write('src/PayForm.tsx', 'changed\n');
  assert.equal(readText('src/PayForm.tsx'), before);
  assert.equal(readText('./src/../src/PayForm.tsx'), before);
  assert.equal(contextOf(t, f).readText('src/PayForm.tsx'), 'changed\n');
});

test('a file that cannot be used is an error, because no rule has seen what is in it', (t) => {
  const f = setup(t);
  f.write(`${f.dir}/screens.json`, '{');
  const [problem, ...others] = lint(f.root, 'checkout', { folder: noRules(t) });
  assert.deepEqual(others, []);
  assert.deepEqual([problem.rule, problem.id, problem.file, problem.severity], ['files', null, `${f.dir}/screens.json`, 'error']);
  assert.match(problem.message, /not valid JSON/);
});

test('an invalid config and an ID with two definitions are errors', (t) => {
  const f = setup(t);
  f.write('docs/ux-superpowers/config.json', { schema: 'ux/config@1', enforcement: 'maybe' });
  f.write(`${f.dir}/zz.json`, nodesFile(makeNode(SCREEN)));
  const folder = noRules(t);
  const problems = lint(f.root, 'checkout', { folder });
  assert.deepEqual(problems.map(({ rule, id, file, severity }) => [rule, id, file, severity]), [
    ['files', null, 'docs/ux-superpowers/config.json', 'error'], ['files', SCREEN, `${f.dir}/screens.json`, 'error'],
  ]);
  assert.match(problems[0].message, /^\/enforcement: must be one of/);
  assert.match(problems[1].message, /more than once.*screens\.json.*zz\.json/);
  assert.equal(run(f.root, ['lint', 'checkout']).status, 1);
  assert.deepEqual(lint(f.root, 'project', { folder }).map(({ file }) => file), ['docs/ux-superpowers/config.json']);
});

test('a kind that nobody can approve in project/ is an error there', (t) => {
  const f = setup(t);
  f.addNodes('components.json', [makeNode('SCR-stray-aaaa')], 'project');
  const folder = noRules(t);
  const [problem, ...others] = lint(f.root, 'project', { folder });
  assert.deepEqual(others, []);
  assert.deepEqual([problem.rule, problem.id, problem.file, problem.severity],
    ['files', 'SCR-stray-aaaa', 'docs/ux-superpowers/project/components.json', 'error']);
  assert.match(problem.message, /SCR.*cannot be approved/);
  // It is no problem of the feature.
  assert.deepEqual(lint(f.root, 'checkout', { folder }), []);
});

test('a listed file that is too large for the rules is an error, unless it is binary', (t) => {
  const f = setup(t);
  const folder = noRules(t);
  const large = Buffer.alloc(MAX_TEXT_BYTES + 1, 'x');
  const picture = Buffer.from(large);
  picture[100] = 0;
  f.write('prototype/pay.png', picture);
  f.write('wireframes/pay.html', '<p>Pay</p>\n');
  f.addNodes('screens.json', [makeNode('WIRE-pay-aaaa', [SCREEN], { files: ['wireframes/pay.html'] })]);
  f.editNode('design.json', 'PROTO-pay-aaaa', { files: ['prototype/pay.html', 'prototype/pay.png'] });
  f.write('prototype/pay.html', large.subarray(1));
  assert.deepEqual(lint(f.root, 'checkout', { folder }), []);

  for (const file of ['wireframes/pay.html', 'prototype/pay.html', 'src/PayForm.tsx', `${f.dir}/brief.md`]) f.write(file, large);
  const problems = lint(f.root, 'checkout', { folder });
  assert.deepEqual(problems.map(({ rule, id, file, severity }) => [rule, id, file, severity]).sort(), [
    ['files', 'DOC-brief-aaaa', `${f.dir}/brief.md`, 'error'],
    ['files', 'PCMP-payform-aaaa', 'src/PayForm.tsx', 'error'],
    ['files', 'PROTO-pay-aaaa', 'prototype/pay.html', 'error'],
    ['files', 'WIRE-pay-aaaa', 'wireframes/pay.html', 'error'],
  ]);
  for (const { message } of problems) assert.match(message, /too large.*no rule has checked it/);
  // The files of a feature are no problem of the project.
  assert.deepEqual(lint(f.root, 'project', { folder }), []);
});

test('a listed file in UTF-16 or behind a link out of the project is an error, because no rule sees its text', (t) => {
  const f = setup(t);
  const folder = noRules(t);
  const elsewhere = tempFolder(t);
  fs.writeFileSync(path.join(elsewhere, 'pay.html'), '<form>Pay</form>\n');
  fs.symlinkSync(elsewhere, path.join(f.root, 'linked'), 'junction');
  fs.symlinkSync(path.join(f.root, 'prototype'), path.join(f.root, 'inside'), 'junction');
  const utf16 = Buffer.from('<form>Pay</form>\n', 'utf16le');
  const files = {
    'prototype/bom.html': Buffer.concat([Buffer.from([0xff, 0xfe]), utf16]),
    'prototype/big-endian.html': Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(utf16).swap16()]),
    'prototype/no-bom.html': utf16,
    // Without a zero byte this would be read as other text.
    'prototype/chinese.html': Buffer.from('\uFEFF\u4ed8\u6b3e', 'utf16le'),
    'prototype/large.html': Buffer.from('x'.repeat(MAX_TEXT_BYTES), 'utf16le'),
  };
  for (const [file, content] of Object.entries(files)) f.write(file, content);
  // Pictures are no text, and a link that stays in the project hides nothing.
  f.write('prototype/pay.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1]));
  f.write('prototype/empty.html', '');
  f.editNode('design.json', 'PROTO-pay-aaaa', {
    files: ['prototype/pay.png', 'prototype/empty.html', 'inside/pay.html', 'linked/pay.html', ...Object.keys(files)],
  });

  const problems = lint(f.root, 'checkout', { folder });
  assert.deepEqual(problems.map(({ rule, id, file, severity }) => [rule, id, file, severity]),
    ['linked/pay.html', ...Object.keys(files)].map((file) => ['files', 'PROTO-pay-aaaa', file, 'error']));
  assert.match(problems[0].message, /link out of the project.*no rule has checked it/);
  assert.ok(!problems[0].message.includes(elsewhere));
  for (const { message } of problems.slice(1)) assert.match(message, /UTF-16.*no rule has checked it: save it as UTF-8/);
  // The rules get the text of the others only.
  const readable = ruleFolder(t, { 'read.cjs': `module.exports = { rule: 'read', check: ({ nodes, readText }) =>
    nodes.get('PROTO-pay-aaaa').data.files.filter((file) => readText(file) !== null)
      .map((file) => ({ id: null, file, message: 'has text', severity: 'note' })) };` });
  const read = lint(f.root, 'checkout', { folder: readable }).filter(({ rule }) => rule === 'read');
  assert.deepEqual(read.map(({ file }) => file), ['prototype/empty.html', 'inside/pay.html']);
});

test('a line is printed after its file', () => {
  const problem = { rule: 'colors', id: 'PCMP-pay-aaaa', file: 'src/Pay.tsx', line: 12, message: 'x', severity: 'error' };
  assert.equal(describeProblem(problem), 'colors: PCMP-pay-aaaa in src/Pay.tsx:12: x');
  assert.equal(describeProblem({ ...problem, line: null }), 'colors: PCMP-pay-aaaa in src/Pay.tsx: x');
});

test('the example in docs/lint-rules.md works, and so does its test', (t) => {
  const guide = fs.readFileSync(path.join(REPO, 'docs/lint-rules.md'), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(guide.split(/\s+/).filter(Boolean).length <= 1000);
  const [rule, itsTest, ...others] = [...guide.matchAll(/^```js\n([\s\S]*?)^```$/gm)].map(([, code]) => code);
  assert.deepEqual(others, []);
  const { plugin, rules } = copyPlugin(t);
  fs.mkdirSync(path.join(plugin, 'tests'));
  fs.copyFileSync(path.join(__dirname, 'helpers.cjs'), path.join(plugin, 'tests/helpers.cjs'));
  fs.writeFileSync(path.join(plugin, 'tests/example.test.cjs'), itsTest);
  const runTest = () => {
    // Without this variable the inner run would report to the outer one.
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    return spawnSync(process.execPath, ['--test', 'tests/example.test.cjs'], { cwd: plugin, env, encoding: 'utf8' });
  };
  // Another rule that always finds something does not matter to it.
  fs.writeFileSync(path.join(rules, 'other.cjs'),
    `module.exports = { rule: 'other', check: () => [{ id: null, file: null, message: 'x', severity: 'error' }] };`);
  assert.equal(runTest().status, 1);
  fs.writeFileSync(path.join(rules, 'todo.cjs'), rule);
  const { status, stdout } = runTest();
  assert.equal(status, 0, stdout);
});

// ---- The command line

test('ux lint exits with 1 when it finds errors, and with 0 when it finds none', (t) => {
  const f = setup(t);
  const { plugin } = copyPlugin(t);
  for (const owner of ['checkout', 'project']) {
    const clean = run(f.root, ['lint', owner], plugin);
    assert.deepEqual([clean.status, clean.stderr], [0, '']);
    assert.match(clean.stdout, new RegExp(`no problems.*${owner}`, 'i'));
  }
  assert.deepEqual(JSON.parse(run(f.root, ['lint', 'checkout', '--json'], plugin).stdout), []);

  const { offline, ...rest } = ALL_STATES;
  setStates(f, rest);
  const text = run(f.root, ['lint', 'checkout'], plugin);
  assert.deepEqual([text.status, text.stderr], [1, '']);
  assert.match(text.stdout, /states: SCR-pay-aaaa in .*screens\.json.*offline/);
  const json = run(f.root, ['lint', 'checkout', '--json'], plugin);
  assert.equal(json.status, 1);
  assert.deepEqual(JSON.parse(json.stdout), lint(f.root, 'checkout', { folder: statesRule(t) }));
  // The shared files have no screens.
  assert.equal(run(f.root, ['lint', 'project'], plugin).status, 0);
});

test('ux lint refuses a feature that does not exist or cannot be read', (t) => {
  const f = setup(t);
  const unknown = run(f.root, ['lint', 'chekout']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /no feature "chekout"/);
  f.write(`${f.dir}/feature.json`, '{');
  const broken = run(f.root, ['lint', 'checkout']);
  assert.equal(broken.status, 2);
  assert.match(broken.stderr, /Repair .*feature\.json/);
});

const approve = (f, { stdout }) => {
  const [, code] = /^ {2}\/ux-superpowers:approve ([a-z2-7]{6})$/m.exec(stdout) ?? assert.fail(stdout);
  return decideByHuman(f.root, { code, action: 'approve' });
};

test('ux request shows the errors of lint and works all the same', (t) => {
  const f = setup(t);
  f.passUpTo('foundation');
  const { plugin, rules } = copyPlugin(t);
  assert.doesNotMatch(run(f.root, ['request', 'checkout', 'structure'], plugin).stdout, /ux lint/);
  const found = (severity) => `{ rule: 'made-up', id: '${SCREEN}', file: 'a.json', message: 'an ${severity}', severity: '${severity}' }`;
  fs.writeFileSync(path.join(rules, 'made-up.cjs'),
    `module.exports = { rule: 'made-up', check: () => [${found('error')}, ${found('note')}] };`);
  const result = run(f.root, ['request', 'checkout', 'structure'], plugin);
  assert.deepEqual([result.status, result.stderr], [0, '']);
  assert.match(result.stdout, /ux lint.*for information.*\n {2}- made-up: SCR-pay-aaaa in a\.json: an error\n/);
  assert.doesNotMatch(result.stdout, /an note/);
  // Confirmed by the plugin without that rule: the code does not depend on what lint found.
  assert.equal(approve(f, result).ok, true);
  assert.equal(deriveFeature(f.root, 'checkout').checkpoints.structure.status, 'passed');
});

test('a request says only once what is wrong with the files', (t) => {
  const f = setup(t);
  const { plugin } = copyPlugin(t);
  const { offline, ...rest } = ALL_STATES;
  setStates(f, rest);
  f.write(`${f.dir}/zz.json`, nodesFile(makeNode('US-pay-aaaa')));
  const structure = run(f.root, ['request', 'checkout', 'structure'], plugin).stdout;
  assert.match(structure, /Still missing[^]*SCR-pay-aaaa.*offline/);
  assert.equal(structure.match(/does not mention these states/g).length, 1);
  assert.equal(structure.match(/is defined more than once/g).length, 1);
  assert.doesNotMatch(structure, /ux lint/);
  // The design does not ask for the states, so there it is said by lint.
  const design = run(f.root, ['request', 'checkout', 'design'], plugin).stdout;
  assert.match(design, /ux lint[^]*states: SCR-pay-aaaa.*offline/);
  assert.equal(design.match(/does not mention these states/g).length, 1);
});

test('ux request works when lint itself fails, and says so', (t) => {
  const f = setup(t);
  f.passUpTo('foundation');
  const { plugin, rules } = copyPlugin(t);
  fs.rmSync(rules, { recursive: true });
  const result = run(f.root, ['request', 'checkout', 'structure'], plugin);
  assert.deepEqual([result.status, result.stderr], [0, '']);
  assert.match(result.stdout, /ux lint.*\n {2}- The check could not run.*ENOENT/);
  assert.doesNotMatch(/The check could not run.*/.exec(result.stdout)[0], /[\\/]/);
  assert.equal(approve(f, result).ok, true);
});

test('after an edit only the rules for it run, and only for the components that list the file', (t) => {
  const { root, addNodes } = setup(t);
  addNodes('handoff.json', [makeNode('PCMP-other-aaaa', [], { files: ['src/Other.tsx'] })]);
  const source = (more) => `module.exports = { rule: 'seen', check: ({ nodes }) => [...nodes.values()].filter(({ kind }) => kind === 'PCMP')
    .map(({ id }) => ({ id, file: null, message: 'seen', severity: 'note' }))${more} };`;
  const seen = (folder, isFile) => lint(root, 'checkout', { folder, isFile }).filter(({ rule }) => rule === 'seen').map(({ id }) => id);
  const isFile = (rel) => rel === 'src/Other.tsx';
  const quick = `, afterEdit: ({ nodes, listFiles }) => [...nodes.values()].filter(({ kind }) => kind === 'PCMP')
    .map(({ id }) => ({ id, file: null, message: typeof listFiles, severity: 'note' }))`;
  const [forEdits, other] = [ruleFolder(t, { 'a.cjs': source(quick) }), ruleFolder(t, { 'a.cjs': source('') })];
  assert.deepEqual(seen(forEdits, isFile), ['PCMP-other-aaaa']);
  assert.deepEqual(seen(other, isFile), []);
  // Nothing after an edit walks through the project.
  assert.equal(lint(root, 'checkout', { folder: forEdits, isFile }).find(({ rule }) => rule === 'seen').message, 'undefined');
  for (const folder of [forEdits, other]) assert.deepEqual(seen(folder), ['PCMP-payform-aaaa', 'PCMP-other-aaaa']);
});
