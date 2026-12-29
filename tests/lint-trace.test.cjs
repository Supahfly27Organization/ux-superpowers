'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { describeProblem, lint } = require('../scripts/lib/lint.cjs');
const { isNamedWithPlace } = require('../scripts/lib/lint/trace.cjs');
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

/** The file and the node that loses its link, what is left of its `deps`, and the IDs at both ends of the gap. */
const LINKS = [
  ['requirement and story', 'requirements.json', 'US-pay-aaaa', [], 'error', ['US-pay-aaaa', 'REQ-pay-aaaa']],
  ['story and flow', 'screens.json', 'FLOW-pay-aaaa', [], 'error', ['FLOW-pay-aaaa', 'US-pay-aaaa']],
  ['flow and screen', 'screens.json', 'SCR-pay-aaaa', ['CMP-button-aaaa'], 'error', ['SCR-pay-aaaa', 'FLOW-pay-aaaa']],
  ['screen and component', 'design.json', 'CMP-payform-aaaa', ['CMP-button-aaaa'], 'error', ['CMP-payform-aaaa', 'SCR-pay-aaaa']],
  ['component and code', 'handoff.json', 'PCMP-payform-aaaa', [], 'error', ['CMP-payform-aaaa', 'PCMP-payform-aaaa']],
  ['requirement and criterion', 'handoff.json', 'AC-pay-aaaa', ['SCR-pay-aaaa'], 'error', ['AC-pay-aaaa', 'REQ-pay-aaaa']],
  ['screen and criterion', 'handoff.json', 'AC-pay-aaaa', ['REQ-pay-aaaa'], 'note', ['AC-pay-aaaa', 'SCR-pay-aaaa']],
];

for (const [name, file, id, deps, severity, ends] of LINKS) {
  test(`without the link between ${name}, one message names both ends`, (t) => {
    const f = setup(t);
    f.deps(file, id, deps);
    const message = f.only();
    assert.ok(message.startsWith(`${severity} `), message);
    // CMP-payform-aaaa is a part of PCMP-payform-aaaa.
    for (const end of ends) assert.match(message, new RegExp(`(?<![\\w-])${end}`));
  });
}

test('a requirement that nobody has taken up yet hides no screen that serves nothing', (t) => {
  const f = setup(t);
  f.addNodes('requirements.json', [makeNode('REQ-new-aaaa')]);
  assert.deepEqual(f.found().filter(([, id]) => id !== 'REQ-new-aaaa'), [], 'the status names the requirement');
  f.addNodes('screens.json', [makeNode('SCR-stray-aaaa', ['CMP-button-aaaa'])]);
  const [[severity, , message]] = f.found().filter(([, id]) => id === 'SCR-stray-aaaa');
  assert.equal(severity, 'error');
  assert.match(message, /serves no requirement.*REQ-new-aaaa/);
});

test('before the first flow or screen, a story without a requirement is named alone', (t) => {
  const f = setup(t);
  for (const name of ['screens.json', 'design.json', 'handoff.json']) f.edit(name, (data) => { data.nodes = []; });
  f.deps('requirements.json', 'US-pay-aaaa', []);
  assert.doesNotMatch(f.only(), /REQ-pay-aaaa/);
});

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
  // A mention without a file says nothing about what exists. The skill asks for the IDs of all that was decided.
  for (const text of ['## Decided\n- The words on the sum (CMP-sum, PROTO-pay)', 'CMP-sum still has to be built, nobody has planned it yet',
    'CMP-sum is new. The styles are in src/ui/base.css', 'The gap between CMP-sum and CMP-button: src/ui/Button.tsx has it', 'CMP-sum\nsrc/ui/Sum.tsx']) {
    f.write(`${f.dir}/handoff-notes.md`, `${text}\n`);
    assert.match(f.only(), /^error CMP-sum-aaaa: .*handoff-notes\.md.*"CMP-sum: /, text);
  }
  f.write(`${f.dir}/handoff-notes.md`, '');
  // A package has no file in the project. One without a scope is named by its folder.
  for (const text of ['CMP-sum: Button of @mui/material', 'CMP-sum: @acme/ui/Sum', 'CMP-sum comes from node_modules/antd', '- CMP-sum (`src/ui/Sum.tsx`)',
    'CMP-sum:src/ui/Sum.tsx', 'CMP-sum: app/(shop)/[id]/Sum.tsx.']) {
    f.write(`${f.dir}/handoff-notes.md`, `${text}\n`);
    assert.deepEqual(f.found(), [], text);
  }
  for (const text of ['CMP-sum: ask @sam, and/or look at https://example.com', 'CMP-sum: data:image/png;base64,iVBO/Rw0/KGgo', 'CMP-sum: @media (min-width: 40em)']) {
    f.write(`${f.dir}/handoff-notes.md`, `${text}\n`);
    assert.match(f.only(), /CMP-sum-aaaa.*@scope\/name.*node_modules\//, text);
  }
  f.write(`${f.dir}/handoff-notes.md`, '');
  settle('it stands in a list of fields', { uses: [{ component: 'CMP-sum-aaaa', file: 'src/ui/Sum.tsx' }] });
  f.editNode('handoff.json', 'PCMP-payform-aaaa', { uses: 'CMP-sum', notes: 'src/ui/Sum.tsx' });
  assert.match(f.only(), /CMP-sum-aaaa/, 'two fields');
  f.editNode('handoff.json', 'PCMP-payform-aaaa', { deps: ['CMP-payform-aaaa', 'SCR-pay-aaaa'], uses: '', notes: '' });
  assert.match(f.only(), /CMP-sum-aaaa.*screen.*not enough/, 'the code names the screen');
  f.editNode('design.json', 'CMP-sum-aaaa', { exists: 'src/ui/Sum.tsx' });
  assert.deepEqual(f.found(), []);
});

/** The time of one run in milliseconds: the fastest of five samples, each of which is long enough to be measured. */
function timeOf(run) {
  let best = Infinity;
  for (let i = 0; i < 5; i += 1) {
    const start = performance.now();
    let count = 0;
    do {
      run();
      count += 1;
    } while (performance.now() - start < 20);
    best = Math.min(best, (performance.now() - start) / count);
  }
  return best;
}

test('a long line after the name of a component takes time in proportion to its length', (t) => {
  const shapes = {
    'slashes': (n) => `CMP-sum: ${'a/'.repeat(n / 2)}`, 'a picture as text': (n) => `CMP-sum: data:image/png;base64,${'iVBORw0KGgo/'.repeat(n / 12)}`,
    'one word': (n) => `CMP-sum: ${'a'.repeat(n)}`, 'dots': (n) => `CMP-sum: /${'.'.repeat(n)}`, 'capitals': (n) => `CMP-sum: ${'AB-'.repeat(n / 3)}`,
    'the name again and again': (n) => 'CMP-sum '.repeat(n / 8), 'spaces': (n) => `CMP-sum${' '.repeat(n)}`, 'scopes': (n) => `CMP-sum: ${'@a'.repeat(n / 2)}`,
  };
  // The short lines come first, so that a pattern that grows too fast is found before it takes minutes.
  for (const length of [600, 30_000]) {
    for (const [name, shape] of Object.entries(shapes)) {
      const [short, long] = [shape(length), shape(4 * length)];
      assert.equal(isNamedWithPlace('CMP-sum-aaaa', long), false, name);
      const ratio = timeOf(() => isNamedWithPlace('CMP-sum-aaaa', long)) / timeOf(() => isNamedWithPlace('CMP-sum-aaaa', short));
      t.diagnostic(`${name}, ${length}: ${ratio.toFixed(1)}`);
      // In proportion it is 4, with the square 16.
      assert.ok(ratio < 9, `${name}: four times ${length} characters take ${ratio.toFixed(1)} times as long`);
    }
  }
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

// ---- A handoff that was signed with a gap

/** A feature with a requirement that has no criterion of its own. */
function withGap(t) {
  const f = setup(t);
  f.addNodes('requirements.json', [makeNode('REQ-tip-aaaa')]);
  f.deps('screens.json', 'SCR-pay-aaaa', ['FLOW-pay-aaaa', 'REQ-tip-aaaa', 'CMP-button-aaaa']);
  const expect = (status, severity, name) => {
    assert.equal(deriveFeature(f.root, f.slug).checkpoints.handoff.status, status, name);
    const message = f.only();
    assert.ok(message.startsWith(`${severity} REQ-tip-aaaa: `), `${name}: ${message}`);
    assert.equal(/signed like this/.test(message), severity === 'note', name);
  };
  return { ...f, expect };
}

test('while the handoff is signed as it stands, a gap in its nodes is a note', (t) => {
  const f = withGap(t);
  f.expect('blocked', 'error', 'nothing is signed');
  f.passUpTo('design');
  f.expect('awaiting-approval', 'error', 'the design is signed');
  f.passUpTo('verified');
  f.expect('passed', 'note', 'all is signed');
  f.write(`${f.dir}/brief.md`, '# Another brief\n');
  f.expect('blocked', 'note', 'the brief changed, the handoff did not');
  f.write(`${f.dir}/brief.md`, '# Brief\n');
  f.write('src/PayForm.tsx', 'changed');
  f.expect('passed', 'note', 'the code changed');
  f.editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['src/PayForm.tsx', 'src/more.ts'] });
  f.expect('stale', 'error', 'the handoff has to be signed again in any case');
});

test('a gap is a note under a waiver, and an error after something signed was removed', (t) => {
  const f = withGap(t);
  f.passUpTo('design');
  f.decide(f.slug, 'handoff', { decision: 'waive', reason: 'x', expires: '2999-01-01T00:00:00Z' });
  f.expect('waived', 'note', 'waived');
  const g = withGap(t);
  g.addNodes('handoff.json', [makeNode('AC-tip-aaaa', ['REQ-tip-aaaa', 'SCR-pay-aaaa'])]);
  g.passUpTo('verified');
  assert.deepEqual(g.found(), []);
  g.removeNode('handoff.json', 'AC-tip-aaaa');
  g.expect('stale', 'error', 'a criterion was removed');
});

test('a test with an old tag stays an error under a signed handoff: correcting it changes nothing that is signed', (t) => {
  const f = setup(t);
  f.write('e2e/pay.spec.ts', testOf('@AC-pay-aaaa') + testOf('@AC-old-bbbb'));
  f.passUpTo('verified');
  assert.match(f.only(), /^error null: .*@AC-old-bbbb/);
});
