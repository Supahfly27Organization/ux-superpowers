'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { describeProblem, lint } = require('../scripts/lib/lint.cjs');
const { judgeReport } = require('../scripts/lib/web-report.cjs');
const { makeFeature, makeNode } = require('./helpers.cjs');

const REPO = path.join(__dirname, '..');
const UX = path.join(REPO, 'scripts', 'ux.cjs');
const ofRule = (problems) => problems.filter(({ rule }) => rule === 'trace');

/** `found` gives what the rule says, as [severity, id, message]. */
function setup(t, options) {
  const f = makeFeature(options);
  t.after(f.cleanup);
  const found = (owner = f.slug) => ofRule(lint(f.root, owner)).map(({ severity, id, message }) => [severity, id, message]);
  /** The one problem that there is now, as "<severity> <id>: <message>". */
  const only = () => {
    const [first, ...others] = found();
    assert.ok(first, 'there is a problem');
    assert.deepEqual(others, [], first[2]);
    return `${first[0]} ${first[1]}: ${first[2]}`;
  };
  const deps = (file, id, list) => f.editNode(file, id, { deps: list });
  /** What `ux status` says about links, without what it says about signatures. */
  const inStatus = () => {
    const { checkpoints, problems } = deriveFeature(f.root, f.slug);
    return [...problems, ...Object.values(checkpoints).flatMap(({ needs }) => needs.filter(({ kind }) => kind === 'requirement').map(({ message }) => message))];
  };
  return { ...f, found, only, deps, inStatus };
}

test('the complete chain and both examples have no problem', (t) => {
  assert.deepEqual(setup(t).found(), []);
  for (const [example, slug] of [['checkout', 'checkout'], ['room-booking', 'book-now']]) {
    assert.deepEqual(ofRule(lint(path.join(REPO, 'examples', example), slug)), [], example);
    assert.deepEqual(ofRule(lint(path.join(REPO, 'examples', example), 'project')), [], example);
  }
});

// ---- Each link of the chain, removed by itself

/** Who names the gap: the status, or the rule. Never both, so that nobody is told twice. */
const LINKS = [
  ['requirement and story', 'requirements.json', 'US-pay-aaaa', [], 'status', /REQ-pay-aaaa/, /SCR or FLOW/],
  ['story and flow', 'screens.json', 'FLOW-pay-aaaa', [], 'status', /REQ-pay-aaaa/, /SCR or FLOW/],
  ['flow and screen', 'screens.json', 'SCR-pay-aaaa', ['CMP-button-aaaa'], 'error', /SCR-pay-aaaa/, /FLOW-pay-aaaa/],
  ['screen and component', 'design.json', 'CMP-payform-aaaa', ['CMP-button-aaaa'], 'error', /CMP-payform-aaaa/, /SCR-pay-aaaa/],
  ['component and code', 'handoff.json', 'PCMP-payform-aaaa', [], 'error', /CMP-payform-aaaa/, /PCMP-payform-aaaa/],
  ['requirement and criterion', 'handoff.json', 'AC-pay-aaaa', ['SCR-pay-aaaa'], 'error', /AC-pay-aaaa/, /REQ-pay-aaaa/],
  ['screen and criterion', 'handoff.json', 'AC-pay-aaaa', ['REQ-pay-aaaa'], 'note', /AC-pay-aaaa/, /SCR-pay-aaaa/],
];

for (const [name, file, id, deps, by, ...ends] of LINKS) {
  test(`without the link between ${name}, one message names both ends`, (t) => {
    const f = setup(t);
    const before = f.inStatus();
    f.deps(file, id, deps);
    const status = f.inStatus().filter((message) => !before.includes(message));
    const rule = f.found().map((problem) => problem.join(' '));
    const all = [...status, ...rule];
    assert.equal(all.length, 1, all.join('\n'));
    assert.equal(rule.length, by === 'status' ? 0 : 1);
    if (rule.length) assert.ok(rule[0].startsWith(by), rule[0]);
    for (const end of ends) assert.match(all[0], end);
  });
}

test('a component without a file, a file that is gone and a criterion without a test are named elsewhere, and not again', (t) => {
  const f = setup(t);
  const before = f.inStatus();
  f.editNode('handoff.json', 'PCMP-payform-aaaa', { files: [] });
  assert.match(f.inStatus().filter((message) => !before.includes(message)).join(), /^PCMP-payform-aaaa in \S+ lists no files/);
  assert.deepEqual(f.found(), []);

  f.editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['src/Gone.tsx'] });
  const run = spawnSync(process.execPath, [UX, 'evidence', f.slug, 'engineering-tests', '--verdict', 'pass', '--by', 'developer'], { cwd: f.root, encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /PCMP-payform-aaaa in \S+ lists src\/Gone\.tsx/);
  assert.deepEqual(f.found(), []);

  const { problems } = judgeReport({ suites: [], errors: [], config: {}, stats: { startTime: '2026-12-01T00:00:00Z' } }, { required: ['AC-pay-aaaa'], newestSource: 0 });
  assert.match(problems.join('\n'), /AC-pay-aaaa is not proven: no test/);
});

// ---- Ends that the status does not see

test('a requirement needs a criterion of its own: one of its neighbour on the same screen does not count', (t) => {
  const f = setup(t);
  f.addNodes('requirements.json', [makeNode('REQ-tip-aaaa')]);
  f.deps('screens.json', 'SCR-pay-aaaa', ['FLOW-pay-aaaa', 'REQ-tip-aaaa', 'CMP-button-aaaa']);
  assert.deepEqual(f.inStatus().filter((message) => message.includes('REQ-tip-aaaa')), []);
  assert.match(f.only(), /^error REQ-tip-aaaa: .*\bAC\b/);
  f.editNode('requirements.json', 'REQ-tip-aaaa', { outOfScope: true });
  assert.deepEqual(f.found(), []);
  f.editNode('requirements.json', 'REQ-tip-aaaa', { outOfScope: false });
  // A criterion may name the story in place of the requirement.
  f.addNodes('requirements.json', [makeNode('US-tip-aaaa', ['REQ-tip-aaaa'])]);
  f.deps('screens.json', 'SCR-pay-aaaa', ['FLOW-pay-aaaa', 'US-tip-aaaa', 'CMP-button-aaaa']);
  f.addNodes('handoff.json', [makeNode('AC-tip-aaaa', ['US-tip-aaaa', 'SCR-pay-aaaa'])]);
  assert.deepEqual(f.found(), []);
});

test('a designed component that no code builds is an error, unless it exists already', (t) => {
  const f = setup(t);
  f.addNodes('design.json', [makeNode('CMP-sum-aaaa', ['SCR-pay-aaaa'])]);
  assert.match(f.only(), /^error CMP-sum-aaaa: .*PCMP/);
  const settle = (name, fields) => {
    f.editNode('handoff.json', 'PCMP-payform-aaaa', fields);
    assert.deepEqual(f.found(), [], name);
  };
  settle('one code component builds two', { deps: ['CMP-payform-aaaa', 'CMP-sum-aaaa'] });
  settle('it is named as one that is used', { deps: ['CMP-payform-aaaa'], uses: 'CMP-sum: src/ui/Sum.tsx, which exists' });
  f.editNode('handoff.json', 'PCMP-payform-aaaa', { uses: 'CMP-summary: another one' });
  assert.match(f.only(), /CMP-sum-aaaa/);
  f.write(`${f.dir}/handoff-notes.md`, 'CMP-sum exists in src/ui/Sum.tsx.\n');
  assert.deepEqual(f.found(), []);
  f.write(`${f.dir}/handoff-notes.md`, '');
  f.editNode('design.json', 'CMP-sum-aaaa', { exists: 'src/ui/Sum.tsx' });
  assert.deepEqual(f.found(), []);
});

test('a part of a component belongs to its screen and its code', (t) => {
  const f = setup(t);
  f.addNodes('design.json', [makeNode('CMP-row-aaaa')]);
  assert.match(f.only(), /^error CMP-row-aaaa: .*screen/);
  f.deps('design.json', 'CMP-payform-aaaa', ['SCR-pay-aaaa', 'CMP-row-aaaa']);
  assert.deepEqual(f.found(), []);
  // A shared component connects nothing: everything uses it.
  f.deps('design.json', 'CMP-payform-aaaa', ['SCR-pay-aaaa', 'CMP-button-aaaa']);
  f.deps('design.json', 'CMP-row-aaaa', ['CMP-button-aaaa']);
  assert.match(f.only(), /^error CMP-row-aaaa: .*screen/);
});

test('code that is for the server, or only for the look, names that instead of a component', (t) => {
  const f = setup(t);
  f.addNodes('handoff.json', [makeNode('API-pay-aaaa', ['REQ-pay-aaaa']), makeNode('PCMP-client-aaaa', ['API-pay-aaaa'], { files: ['src/api.ts'] }),
    makeNode('PCMP-theme-aaaa', ['TOK-color-aaaa'], { files: ['src/theme.css'] })]);
  assert.deepEqual(f.found(), []);
  f.addNodes('handoff.json', [makeNode('PCMP-extra-aaaa', [], { files: ['src/Extra.tsx'] })]);
  assert.match(f.only(), /^error PCMP-extra-aaaa: .*CMP/);
  f.deps('handoff.json', 'PCMP-extra-aaaa', ['PCMP-theme-aaaa']);
  assert.deepEqual(f.found(), []);
});

test('a flow or story that no screen takes up is a note, because some things happen on no screen', (t) => {
  const f = setup(t);
  f.addNodes('screens.json', [makeNode('FLOW-mail-aaaa', ['US-pay-aaaa'])]);
  assert.match(f.only(), /^note FLOW-mail-aaaa: .*screen/);
  f.editNode('screens.json', 'FLOW-mail-aaaa', { steps: [{ id: 'a', kind: 'start', text: 'x', screen: 'SCR-pay-aaaa', next: ['b'] }, { id: 'b', kind: 'end', text: 'y' }] });
  assert.deepEqual(f.found(), []);
  f.addNodes('requirements.json', [makeNode('US-gift-aaaa', ['REQ-pay-aaaa'])]);
  assert.match(f.only(), /^note US-gift-aaaa: .*screen/);
  f.editNode('requirements.json', 'US-gift-aaaa', { outOfScope: true });
  assert.deepEqual(f.found(), []);
});

test('a screen that no criterion names is a note', (t) => {
  const f = setup(t);
  f.addNodes('screens.json', [makeNode('SCR-done-aaaa', ['FLOW-pay-aaaa', 'CMP-button-aaaa'])]);
  assert.match(f.only(), /^note SCR-done-aaaa: .*AC/);
  f.editNode('screens.json', 'SCR-done-aaaa', { outOfScope: true });
  assert.deepEqual(f.found(), []);
});

// ---- When a link is due

test('a feature at an earlier step misses nothing that belongs to a later one', (t) => {
  const f = setup(t);
  const nodes = (name) => JSON.parse(f.read(`${f.dir}/${name}`)).nodes;
  const [design, handoff, screens] = ['design.json', 'handoff.json', 'screens.json'].map(nodes);
  const set = (name, list) => f.edit(name, (data) => { data.nodes = list; });
  const steps = [
    ['the design is there, the handoff is not', () => set('handoff.json', [])],
    ['only criteria are written', () => set('handoff.json', handoff.filter(({ kind }) => kind === 'AC'))],
    ['only code is planned', () => set('handoff.json', handoff.filter(({ kind }) => kind === 'PCMP'))],
    ['the prototype comes first', () => { set('handoff.json', []); set('design.json', design.filter(({ kind }) => kind === 'PROTO')); }],
    ['the structure', () => set('design.json', [])],
    ['flows without screens', () => set('screens.json', screens.filter(({ kind }) => kind === 'FLOW'))],
    ['requirements', () => set('screens.json', [])],
  ];
  for (const [name, go] of steps) {
    go();
    assert.deepEqual(f.found(), [], name);
  }
});

test('an ID that does not exist is left to the status', (t) => {
  const f = setup(t);
  f.deps('screens.json', 'SCR-pay-aaaa', ['FLOW-gone-aaaa', 'CMP-button-aaaa']);
  f.deps('design.json', 'CMP-payform-aaaa', ['SCR-gone-aaaa']);
  f.deps('handoff.json', 'PCMP-payform-aaaa', ['CMP-gone-aaaa']);
  f.deps('handoff.json', 'AC-pay-aaaa', ['REQ-gone-aaaa', 'SCR-gone-aaaa']);
  assert.deepEqual(f.found().filter(([severity]) => severity === 'error'), []);
});

test('without any requirement the status asks for the first one, and nothing is said about each node', (t) => {
  const f = setup(t);
  f.edit('requirements.json', (data) => { data.nodes = []; });
  f.deps('screens.json', 'FLOW-pay-aaaa', []);
  f.deps('handoff.json', 'AC-pay-aaaa', ['SCR-pay-aaaa']);
  assert.match(f.inStatus().join('\n'), /There is no requirement/);
  assert.deepEqual(f.found(), []);
});

test('without the module frontend no code is planned, and without the module ux code needs no design', (t) => {
  const f = setup(t);
  const only = (name) => f.write('docs/ux-superpowers/config.json', { schema: 'ux/config@1', modules: [name] });
  f.addNodes('design.json', [makeNode('CMP-sum-aaaa', ['SCR-pay-aaaa'])]);
  only('ux');
  assert.deepEqual(f.found(), []);
  f.removeNode('design.json', 'CMP-sum-aaaa');
  f.addNodes('handoff.json', [makeNode('PCMP-extra-aaaa', [], { files: ['src/Extra.tsx'] })]);
  only('frontend');
  assert.deepEqual(f.found(), []);
});

test('a bug fix, a refactor, an emergency and an audit have a short chain', (t) => {
  for (const changeType of ['bugfix', 'refactor', 'emergency', 'audit']) {
    const f = setup(t, { changeType });
    for (const [file, id] of [['screens.json', 'SCR-pay-aaaa'], ['design.json', 'CMP-payform-aaaa'], ['handoff.json', 'AC-pay-aaaa'], ['handoff.json', 'PCMP-payform-aaaa']]) f.deps(file, id, []);
    assert.deepEqual(f.found(), [], changeType);
  }
});

// ---- Tests

const testOf = (tag, more = '') => `import { test } from '@playwright/test';\n${more}\ntest('pays', { tag: '${tag}' }, async () => {});\n`;

test('a test for a criterion that is gone is an error at its line, in every type of work', (t) => {
  for (const changeType of ['feature', 'bugfix']) {
    const f = setup(t, { changeType });
    f.write('e2e/pay.spec.ts', testOf('@AC-pay-aaaa') + testOf('@AC-old-bbbb'));
    const [problem, ...others] = ofRule(lint(f.root, f.slug));
    assert.deepEqual(others, []);
    assert.deepEqual([problem.severity, problem.file, problem.line], ['error', 'e2e/pay.spec.ts', 6]);
    assert.match(describeProblem(problem), /e2e\/pay\.spec\.ts:6: .*@AC-old-bbbb/);
  }
});

test('a tag of another feature, in a comment or in a file of nobody is no problem', (t) => {
  const f = setup(t);
  f.addFeature('refund');
  f.edit('handoff.json', (data) => { data.nodes = [makeNode('AC-refund-aaaa')]; }, 'refund');
  f.write('e2e/pay.spec.ts', testOf('@AC-pay-aaaa', '// before: @AC-old-bbbb') + testOf('@AC-refund-aaaa'));
  f.write('e2e/other.spec.ts', testOf('@AC-lost-bbbb'));
  f.write('node_modules/x/pay.spec.ts', testOf('@AC-pay-aaaa') + testOf('@AC-old-bbbb'));
  assert.deepEqual(f.found(), []);
  // The sources of the feature are src/**.
  f.write('src/pay.test.ts', testOf('@AC-lost-bbbb'));
  assert.match(f.only(), /@AC-lost-bbbb/);
  // A feature that cannot be read may have the criterion.
  fs.writeFileSync(path.join(f.root, 'docs/ux-superpowers/features/refund/handoff.json'), '{');
  assert.deepEqual(f.found(), []);
});
