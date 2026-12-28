'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { runCheck } = require('../scripts/lib/check.cjs');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { makeProject, makeFeature, makeApprovedFeature, makeNode, nodesFile } = require('./helpers.cjs');

const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
const DOCS = 'docs/ux-superpowers';
const CONFIG = `${DOCS}/config.json`;
const UI = { include: ['**/*.tsx'] };
const FORM = 'src/PayForm.tsx';
const NEW_PAGE = 'src/Refund.tsx';

function configure(project, { enforcement, ui, approvals } = {}) {
  project.write(CONFIG, { schema: 'ux/config@1', enforcement, approvals, ui: { ...UI, ...ui } });
}

function setup(t, { make = makeApprovedFeature, config, ...options } = {}) {
  const feature = make(options);
  t.after(feature.cleanup);
  configure(feature, config);
  return feature;
}

const change = (file, status = 'M') => ({ path: file, status });
const check = ({ root }, changed, approvers = []) => runCheck(root, { changed, approvers });
const CLEAN = { ok: true, errors: [], warnings: [] };

/** Changes the built form, which makes the verification of its feature out of date. */
function editForm(feature) {
  feature.write(FORM, 'export const PayForm = () => <form />;\n');
  return [change(FORM)];
}

/** Exactly the list `kind` holds messages, and one of them matches every pattern. */
function assertReported(result, kind, ...patterns) {
  const other = kind === 'errors' ? 'warnings' : 'errors';
  assert.deepEqual(result[other], []);
  assert.equal(result.ok, kind === 'warnings');
  assert.ok(result[kind].some((text) => patterns.every((pattern) => text.includes(pattern))), result[kind].join('\n'));
}

const recordFile = (feature, folder, owner = 'features/checkout') =>
  `${DOCS}/${owner}/${folder}/${fs.readdirSync(path.join(feature.root, DOCS, owner, folder))[0]}`;

// ---- records

test('a modified or deleted decision, evidence or finding file is an error in every mode', (t) => {
  for (const enforcement of ['off', 'warn']) {
    const feature = setup(t, { config: { enforcement } });
    feature.find({ severity: 'minor' });
    for (const folder of ['decisions', 'evidence', 'findings']) {
      for (const status of ['M', 'D']) {
        const file = recordFile(feature, folder);
        assertReported(check(feature, [change(file, status)]), 'errors', file, 'never changed', uxCommand('status'));
      }
      assert.deepEqual(check(feature, [change(recordFile(feature, folder), 'A')]), CLEAN);
    }
  }
});

test('a folder that only has the name of a record folder holds ordinary files', (t) => {
  const feature = setup(t);
  assert.deepEqual(check(feature, [change('src/evidence/upload.ts', 'D'), change(`${DOCS}/notes/decisions/a.md`)]), CLEAN);
});

test('an invalid record or artifact is an error, also when enforcement is off', (t) => {
  const feature = setup(t, { config: { enforcement: 'off' } });
  feature.write(`${feature.dir}/screens.json`, '{ not json');
  feature.write(`${feature.dir}/evidence/notes.json`, '{}');
  feature.write(`${DOCS}/project/tokens.json`, '{ not json');
  feature.addFeature('other');
  const result = check(feature, []);
  assertReported(result, 'errors', `${feature.dir}/screens.json`, 'not valid JSON', uxCommand('status'));
  assertReported(result, 'errors', `${feature.dir}/evidence/notes.json`, 'not a record file');
  assertReported(result, 'errors', `${DOCS}/project/tokens.json`, 'not valid JSON');
  // Project files are loaded with every feature; each problem is named once.
  assert.equal(new Set(result.errors).size, result.errors.length);
});

test('an error in config.json is an error in every mode', (t) => {
  const feature = setup(t);
  feature.write(CONFIG, { schema: 'ux/config@1', enforcement: 'off', nonsense: true });
  assertReported(check(feature, []), 'errors', 'config.json', 'nonsense', uxCommand('status'));
});

// ---- open checkpoints

test('a UI file of a feature with an open checkpoint is an error in block and a warning in warn', (t) => {
  for (const [enforcement, kind] of [['block', 'errors'], ['warn', 'warnings']]) {
    const notReady = setup(t, { make: makeFeature, config: { enforcement } });
    const result = check(notReady, [change(FORM)]);
    assertReported(result, kind, FORM, 'not ready for code', uxCommand('request project foundation'));
    // The verification waits for the code gate, so only one of them is named.
    assert.equal(result[kind].length, 1);

    const unverified = setup(t, { config: { enforcement } });
    assert.deepEqual(check(unverified, [change(FORM)]), CLEAN);
    assertReported(check(unverified, editForm(unverified)), kind, FORM, 'verified', 'out of date', uxCommand('status checkout'));
  }
});

test('a bug fix is held by its own verified checkpoint', (t) => {
  const feature = setup(t, { make: makeFeature, changeType: 'bugfix', config: { enforcement: 'block' } });
  assertReported(check(feature, [change(FORM)]), 'errors', FORM, 'verified', uxCommand('status checkout'));
});

test('a deleted UI file counts as a change', (t) => {
  const feature = setup(t, { config: { enforcement: 'block' } });
  fs.rmSync(path.join(feature.root, FORM));
  assertReported(check(feature, [change(FORM, 'D')]), 'errors', FORM, 'verified');
});

test('a shared component that is not approved is reported', (t) => {
  const feature = setup(t, { config: { enforcement: 'block' } });
  feature.addNodes(
    'components.json',
    [makeNode('PCMP-button-aaaa', ['CMP-button-aaaa'], { files: ['src/ui/Button.tsx'] })],
    'project',
  );
  assertReported(check(feature, [change('src/ui/Button.tsx')]), 'errors', 'src/ui/Button.tsx', 'PCMP-button-aaaa');
});

// ---- unknown UI files

test('an unknown UI file follows ui.unknown, whatever the enforcement', (t) => {
  const changed = [change('pages/About.tsx', 'A')];
  for (const [unknown, enforcement, kind] of [['block', 'warn', 'errors'], ['warn', 'block', 'warnings']]) {
    const feature = setup(t, { config: { enforcement, ui: { unknown } } });
    assertReported(check(feature, changed), kind, 'pages/About.tsx', 'no feature', uxCommand('feature <slug>'));
  }
  assert.deepEqual(check(setup(t, { config: { ui: { unknown: 'off' } } }), changed), CLEAN);
});

test('a UI file that only an audit claims is unknown, because an audit changes nothing', (t) => {
  const feature = setup(t, { make: makeFeature, changeType: 'audit', config: { ui: { unknown: 'block' } } });
  assertReported(check(feature, [change('src/Other.tsx')]), 'errors', 'src/Other.tsx', 'no feature');
});

// ---- external approval

test('external-verified needs the names of the approving reviewers', (t) => {
  const approvals = { releaseAssurance: 'external-verified' };
  const feature = setup(t, { config: { approvals } });
  for (const approvers of [[], ['', ' ']]) {
    assertReported(check(feature, [], approvers), 'errors', CONFIG, '--approvers', uxCommand('check'));
  }
  assert.deepEqual(check(feature, [], ['sam']), CLEAN);
});

// ---- bug fixes and refactors

/** An approved feature "checkout" and, beside it, a repair that the change records something for. */
function setupRepair(t, type, config) {
  const feature = setup(t, { config });
  feature.addFeature('fix', type);
  feature.edit('feature.json', (data) => { data.sources = []; }, 'fix');
  return { feature, inDiff: change(`${DOCS}/features/fix/feature.json`, 'A') };
}

test('a bugfix or refactor that adds a UI file must correct its change type', (t) => {
  for (const type of ['bugfix', 'refactor']) {
    const { feature, inDiff } = setupRepair(t, type);
    assertReported(check(feature, [inDiff, change(NEW_PAGE, 'A')]), 'errors', NEW_PAGE, type, 'changeType',
      uxCommand('status fix'));
  }
});

test('a UI file that only a repair claims counts, without any change to its folder', (t) => {
  const feature = setup(t, { make: makeFeature, changeType: 'bugfix' });
  const result = check(feature, [change(NEW_PAGE, 'A')]);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /src\/Refund\.tsx.*bugfix.*changeType/);
});

test('an old repair does not speak for a file that a designed feature claims', (t) => {
  const feature = setup(t);
  feature.addFeature('fix', 'bugfix');
  const result = check(feature, [change(NEW_PAGE, 'A')]);
  assert.doesNotMatch(result.errors.join('\n'), /changeType/);
});

test('a new UI file of designed work in the same change is not blamed on a repair', (t) => {
  const { feature, inDiff } = setupRepair(t, 'bugfix');
  const designed = change(`${feature.dir}/feature.json`);
  assert.deepEqual(check(feature, [inDiff, designed, change(NEW_PAGE, 'A')]).errors, []);
});

test('a bugfix that edits or removes an approved artifact must correct its change type', (t) => {
  const { feature, inDiff } = setupRepair(t, 'bugfix');
  const screens = `${feature.dir}/screens.json`;
  for (const file of [screens, 'prototype/pay.html', `${DOCS}/project/tokens.json`, `${feature.dir}/brief.md`]) {
    assertReported(check(feature, [inDiff, change(file)]), 'errors', file, 'approved', 'changeType', uxCommand('status fix'));
  }
  fs.rmSync(path.join(feature.root, `${feature.dir}/handoff.json`));
  assertReported(check(feature, [inDiff, change(`${feature.dir}/handoff.json`, 'D')]), 'errors', 'handoff.json', 'approved');
  // Without a repair, editing an artifact is ordinary design work.
  assert.deepEqual(check(feature, [change(screens)]), CLEAN);
});

test('a component keeps its file with designed work, although only a repair has matching sources', (t) => {
  const feature = setup(t);
  feature.addFeature('fix', 'bugfix');
  feature.edit('feature.json', (data) => { data.sources = []; });
  const result = check(feature, [change(FORM), change(`${feature.dir}/screens.json`)]);
  assert.doesNotMatch(result.errors.join('\n'), /changeType/);
});

test('a rejection does not make a file an approved artifact', (t) => {
  const { feature, inDiff } = setupRepair(t, 'bugfix');
  feature.write(`${feature.dir}/notes.json`, nodesFile(makeNode('FLOW-note-aaaa')));
  feature.decide('checkout', 'structure', {
    decision: 'reject', reason: 'no', covers: { 'FLOW-note-aaaa': { own: 'x', deps: {} } },
  });
  assert.deepEqual(check(feature, [inDiff, change(`${feature.dir}/notes.json`)]).errors, []);
});

test('a bugfix may edit files that were never approved', (t) => {
  const { feature, inDiff } = setupRepair(t, 'bugfix');
  assert.deepEqual(check(feature, [inDiff, change(`${DOCS}/features/fix/notes.md`, 'A'), change('README.md')]), CLEAN);
});

// ---- enforcement off

test('with enforcement off only record problems are reported', (t) => {
  const config = { enforcement: 'off', ui: { unknown: 'block' }, approvals: { releaseAssurance: 'external-verified' } };
  const { feature, inDiff } = setupRepair(t, 'bugfix', config);
  const changed = [...editForm(feature), inDiff, change('pages/About.tsx', 'A'), change(`${feature.dir}/screens.json`)];
  assert.deepEqual(check(feature, changed), CLEAN);
});

// ---- the command, on real repositories

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function commit(cwd, message) {
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-qm', message);
}

/** Everything committed on main, then a branch "work" for the change. */
function startRepository(folder) {
  git(folder, 'init', '-q', '-b', 'main');
  git(folder, 'config', 'user.name', 'Test');
  git(folder, 'config', 'user.email', 'test@example.invalid');
  git(folder, 'config', 'commit.gpgsign', 'false');
  commit(folder, 'base');
  git(folder, 'checkout', '-qb', 'work');
}

function ux(cwd, ...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [UX, ...args], { cwd, encoding: 'utf8' });
  return { exit: status, stdout, stderr };
}

test('a backend-only change passes with no output', (t) => {
  const feature = setup(t, { config: { enforcement: 'block', ui: { unknown: 'block' } } });
  startRepository(feature.root);
  feature.write('src/api/orders.ts', 'export const orders = [];\n');
  commit(feature.root, 'backend');
  const { exit, stdout, stderr } = ux(feature.root, 'check', '--base', 'main', '--approvers', '');
  assert.deepEqual([exit, stdout.trim(), stderr], [0, '', '']);
});

test('a UI edit made through a shell is caught, because only the diff matters', (t) => {
  const feature = setup(t, { config: { enforcement: 'block' } });
  startRepository(feature.root);
  execFileSync(process.execPath, ['-e', `require('fs').appendFileSync('${FORM}', '// hurry\\n')`], { cwd: feature.root });
  commit(feature.root, 'shell edit');
  const { exit, stdout } = ux(feature.root, 'check', '--base', 'main');
  assert.equal(exit, 1);
  assert.match(stdout, /^Error: src\/PayForm\.tsx: .*verified/m);
});

test('a project in a subfolder sees its own files, also with accents and spaces in their names', (t) => {
  const outer = makeProject({ 'README.md': 'x\n' });
  t.after(outer.cleanup);
  const inner = 'apps/a web é';
  outer.write(`${inner}/${CONFIG}`, { schema: 'ux/config@1', ui: UI });
  startRepository(outer.root);
  outer.write(`${inner}/pages/Página de début.tsx`, 'x\n');
  outer.write('pages/Elsewhere.tsx', 'x\n');
  commit(outer.root, 'pages');
  const { exit, stdout } = ux(path.join(outer.root, inner), 'check', '--base', 'main');
  assert.equal(exit, 0);
  assert.match(stdout, /^Warning: pages\/Página de début\.tsx: /);
  assert.doesNotMatch(stdout, /Elsewhere/);
});

test('a base that starts with "-", is unknown, or a shallow clone ends with exit 2', (t) => {
  const feature = setup(t);
  startRepository(feature.root);
  feature.write('README.md', 'x\n');
  commit(feature.root, 'second');

  const clone = makeProject();
  t.after(clone.cleanup);
  git(clone.root, 'clone', '-q', '--depth', '1', pathToFileURL(feature.root).href, 'copy');

  const cases = [
    [feature.root, '--base=--output=stolen', /may not start with "-"/],
    [feature.root, '--base=no-such-branch', /fetch-depth: 0/],
    [path.join(clone.root, 'copy'), '--base=HEAD', /shallow.*fetch-depth: 0/s],
  ];
  for (const [cwd, base, pattern] of cases) {
    const { exit, stdout, stderr } = ux(cwd, 'check', base);
    assert.deepEqual([exit, stdout], [2, ''], stderr);
    assert.match(stderr, pattern);
    assert.ok(!fs.existsSync(path.join(cwd, 'stolen')));
  }
});

test('the command needs --base and is listed in the help', (t) => {
  const feature = setup(t);
  assert.equal(ux(feature.root, 'check').exit, 2);
  assert.match(ux(feature.root, 'help').stdout, /ux check --base <ref>/);
});
