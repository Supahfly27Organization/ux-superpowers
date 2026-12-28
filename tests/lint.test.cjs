'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { DESIGNED } = require('../scripts/lib/gates.cjs');
const { lint } = require('../scripts/lib/lint.cjs');
const { decideByHuman } = require('../scripts/lib/requests.cjs');
const { ALL_STATES, makeNode } = require('./helpers.cjs');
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
  for (const changeType of [...DESIGNED, 'bugfix', 'audit']) {
    const f = setup(t, { changeType });
    assert.deepEqual(lint(f.root, 'checkout'), [], changeType);
    f.addNodes('screens.json', [makeNode('SCR-done-aaaa', ['FLOW-pay-aaaa'])]);
    setStates(f, broken);
    const problems = lint(f.root, 'checkout');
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

test('a rule gets the nodes of the feature and of the project, the config and the files of the project', (t) => {
  const f = setup(t);
  const outside = `${f.root}.txt`;
  fs.writeFileSync(outside, 'secret');
  t.after(() => fs.rmSync(outside));
  const texts = ['prototype/pay.html', 'none.html', `../${path.basename(outside)}`];
  const folder = ruleFolder(t, {
    'spy.cjs': `module.exports = { rule: 'spy', check: ({ readText, ...context }) =>
      [{ ...context, texts: ${JSON.stringify(texts)}.map(readText) }] };`,
  });
  const [seen] = lint(f.root, 'checkout', { folder });
  assert.deepEqual([seen.root, seen.slug, seen.changeType], [f.root, 'checkout', 'feature']);
  assert.ok(seen.nodes.has(SCREEN) && seen.nodes.has('CMP-button-aaaa'));
  assert.equal(seen.config.enforcement, 'warn');
  assert.deepEqual(seen.texts, ['<form>Pay</form>\n', null, null]);

  const [shared] = lint(f.root, 'project', { folder });
  assert.equal(shared.slug, 'project');
  assert.ok(shared.nodes.has('CMP-button-aaaa') && !shared.nodes.has(SCREEN));
});

test('a file that cannot be used is an error, because no rule has seen what is in it', (t) => {
  const f = setup(t);
  f.write(`${f.dir}/screens.json`, '{');
  const [problem, ...others] = lint(f.root, 'checkout');
  assert.deepEqual(others, []);
  assert.deepEqual([problem.rule, problem.id, problem.file, problem.severity], ['files', null, `${f.dir}/screens.json`, 'error']);
  assert.match(problem.message, /not valid JSON/);
});

// ---- The command line

test('ux lint exits with 1 when it finds errors, and with 0 when it finds none', (t) => {
  const f = setup(t);
  for (const owner of ['checkout', 'project']) {
    const clean = run(f.root, ['lint', owner]);
    assert.deepEqual([clean.status, clean.stderr], [0, '']);
    assert.match(clean.stdout, new RegExp(`no problems.*${owner}`, 'i'));
  }
  assert.deepEqual(JSON.parse(run(f.root, ['lint', 'checkout', '--json']).stdout), []);

  const { offline, ...rest } = ALL_STATES;
  setStates(f, rest);
  const text = run(f.root, ['lint', 'checkout']);
  assert.deepEqual([text.status, text.stderr], [1, '']);
  assert.match(text.stdout, /states: SCR-pay-aaaa in .*screens\.json.*offline/);
  const json = run(f.root, ['lint', 'checkout', '--json']);
  assert.equal(json.status, 1);
  assert.deepEqual(JSON.parse(json.stdout), lint(f.root, 'checkout'));
  // The shared files have no screens.
  assert.equal(run(f.root, ['lint', 'project']).status, 0);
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

/** A copy of the plugin whose folder of rules a test may change. */
function copyPlugin(t) {
  const plugin = tempFolder(t);
  for (const name of ['scripts', 'schemas']) fs.cpSync(path.join(REPO, name), path.join(plugin, name), { recursive: true });
  return { plugin, rules: path.join(plugin, 'scripts/lib/lint') };
}

const approve = (f, { stdout }) => {
  const [, code] = /^ {2}\/ux-superpowers:approve ([a-z2-7]{6})$/m.exec(stdout) ?? assert.fail(stdout);
  return decideByHuman(f.root, { code, action: 'approve' });
};

test('ux request shows the errors of lint and works all the same', (t) => {
  const f = setup(t);
  f.passUpTo('foundation');
  assert.doesNotMatch(run(f.root, ['request', 'checkout', 'structure']).stdout, /ux lint/);

  const { plugin, rules } = copyPlugin(t);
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

test('ux request works when lint itself fails, and says so', (t) => {
  const f = setup(t);
  f.passUpTo('foundation');
  const { plugin, rules } = copyPlugin(t);
  fs.rmSync(rules, { recursive: true });
  const result = run(f.root, ['request', 'checkout', 'structure'], plugin);
  assert.deepEqual([result.status, result.stderr], [0, '']);
  assert.match(result.stdout, /ux lint.*\n {2}- The check could not run/);
  assert.equal(approve(f, result).ok, true);
});
