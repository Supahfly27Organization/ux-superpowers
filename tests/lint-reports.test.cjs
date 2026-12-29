'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { hashBuffer } = require('../scripts/lib/hash.cjs');
const { lint } = require('../scripts/lib/lint.cjs');
const { validate } = require('../scripts/lib/schema.cjs');
const { CRITERIA, isCheckedByAxe } = require('../scripts/lib/wcag.cjs');
const { makeFeature } = require('./helpers.cjs');

const FEATURE = 'docs/ux-superpowers/features/checkout';
const SKILL = path.join(__dirname, '..', 'skills/ux/accessibility-review/references');

const reportsOf = (root) => lint(root, 'checkout').filter(({ rule }) => rule === 'reports');

/** A complete report in which everything was checked by hand. `change` gets it and a function that finds a criterion. */
const accessibility = (change = () => {}) => {
  const report = {
    schema: 'ux/accessibility-report@1', feature: 'checkout', at: '2026-05-04T10:00:00Z', target: 'app',
    tool: { name: 'axe-core', version: '4.14.1' },
    looked: [{ state: 'default', as: 'app' }],
    criteria: CRITERIA.map(({ id }) => ({ id, status: 'pass', method: 'manual', note: 'Checked in every state' })),
  };
  change(report, (id) => report.criteria.find((one) => one.id === id));
  return report;
};
const real = (change = {}) => ({
  schema: 'ux/usability@1', kind: 'real', feature: 'checkout', at: '2026-05-04T10:00:00Z', looked: 'the prototype',
  source: 'Notes of the person who led the sessions',
  tasks: [{ id: 'task 1', scenario: 'Your bill came today. Settle it.' }],
  results: [{ person: 'person 1', task: 'task 1', outcome: 'done', seconds: 40, seen: 'Looked for the total first' }],
  ...change,
});
const simulated = (change = {}) => ({
  schema: 'ux/usability@1', kind: 'simulated', feature: 'checkout', at: '2026-05-04T10:00:00Z', looked: 'the prototype',
  tasks: [{ id: 'task 1', scenario: 'Your bill came today. Settle it.' }],
  results: [{ task: 'task 1', step: 'Finds the total', seen: 'It is the largest number' }],
  ...change,
});

function setup(t) {
  const feature = makeFeature();
  t.after(feature.cleanup);
  return feature;
}

/** Asserts that this file alone gives one error with the pattern. */
function assertError(t, name, content, pattern) {
  const { root, write } = setup(t);
  write(`${FEATURE}/${name}`, content);
  const found = reportsOf(root);
  assert.equal(found.length, 1, JSON.stringify(found, null, 1));
  assert.match(found[0].message, pattern);
  assert.deepEqual([found[0].severity, found[0].file], ['error', `${FEATURE}/${name}`]);
}

// ---- the list of criteria

test('there are 55 criteria of WCAG 2.2 at the levels A and AA, without the one that was removed', () => {
  assert.equal(CRITERIA.length, 55);
  assert.equal(new Set(CRITERIA.map(({ id }) => id)).size, 55);
  assert.ok(CRITERIA.every(({ level, name }) => ['A', 'AA'].includes(level) && name));
  assert.ok(!CRITERIA.some(({ id }) => id === '4.1.1'));
  assert.deepEqual(['2.4.11', '2.5.7', '3.2.6', '3.3.7', '3.3.8'].filter(isCheckedByAxe), []);
  assert.ok(['1.4.3', '2.5.8', '4.1.2'].every(isCheckedByAxe));
});

test('the table and the empty report of the skill name the same criteria', () => {
  const rows = fs.readFileSync(path.join(SKILL, 'criteria.md'), 'utf8').matchAll(/^\| (\d\.\d\.\d+) \| (A+) \| ([^|]+) \| (part|no) \|/gm);
  assert.deepEqual([...rows].map(([, id, level, name, axe]) => ({ id, level, name, axe })),
    CRITERIA.map(({ id, level, name }) => ({ id, level, name, axe: isCheckedByAxe(id) ? 'part' : 'no' })));
  const empty = JSON.parse(fs.readFileSync(path.join(SKILL, 'empty-report.json'), 'utf8'));
  assert.deepEqual(empty.criteria.map(({ id }) => id), CRITERIA.map(({ id }) => id));
  assert.ok(empty.criteria.every(({ status, note }) => status === 'not-tested' && note === ''));
  // It cannot be handed in as it is.
  assert.notDeepEqual(validate(require('../schemas/accessibility-report.schema.json'), empty), []);
});

// ---- accessibility reports

test('complete reports, and a feature without any, have no problem', (t) => {
  const { root, write } = setup(t);
  assert.deepEqual(reportsOf(root), []);
  write(`${FEATURE}/accessibility/1.json`, accessibility());
  write(`${FEATURE}/usability/real-1.json`, real());
  write(`${FEATURE}/usability/simulated-1.json`, simulated());
  write(`${FEATURE}/usability/plan-1.md`, '# Plan\n');
  assert.deepEqual(reportsOf(root), []);
  assert.deepEqual(lint(root, 'project').filter(({ rule }) => rule === 'reports'), []);
});

test('a report with 54 criteria is an error that names the one that is missing', (t) => {
  assertError(t, 'accessibility/1.json', accessibility((report) => { report.criteria.splice(5, 1); }),
    /leaves out 1 of the 55 criteria: 1\.2\.5/);
});

test('a criterion that is there twice, or is not at level A or AA, is an error', (t) => {
  assertError(t, 'accessibility/1.json', accessibility((report) => { report.criteria.push({ ...report.criteria[0] }); }),
    /1\.1\.1 more than once/);
  const other = { id: '4.1.1', status: 'pass', method: 'manual', note: 'x' };
  assertError(t, 'accessibility/1.json', accessibility((report) => { report.criteria.push(other); }), /4\.1\.1.*no criterion/);
});

test('automation alone never gives a pass', (t) => {
  const passing = (id) => accessibility((report, get) => { get(id).method = 'automated'; });
  assertError(t, 'accessibility/1.json', passing('2.4.11'), /2\.4\.11.*axe-core has no rule for it/);
  assertError(t, 'accessibility/1.json', passing('1.4.3'), /1\.4\.3.*checks only a part/);
});

test('automation can find a fault only where axe-core has a rule', (t) => {
  const { root, write } = setup(t);
  const result = (id, status) => accessibility((report, get) => Object.assign(get(id), { status, method: 'automated' }));
  for (const status of ['fail', 'manual-needed']) {
    write(`${FEATURE}/accessibility/1.json`, result('1.4.3', status));
    assert.deepEqual(reportsOf(root), []);
  }
  assertError(t, 'accessibility/1.json', result('3.3.7', 'fail'), /3\.3\.7.*no rule/);
  assertError(t, 'accessibility/1.json', result('1.2.2', 'not-applicable'), /1\.2\.2.*"manual"/);
});

test('a result of axe-core needs its version', (t) => {
  assertError(t, 'accessibility/1.json', accessibility((report, get) => {
    delete report.tool;
    Object.assign(get('1.4.3'), { status: 'fail', method: 'automated' });
  }), /"tool"/);
});

test('another tool may find a fault where axe-core has no rule, but gives no pass either', (t) => {
  const { root, write } = setup(t);
  const result = (status) => accessibility((report, get) => {
    report.tool = { name: 'another checker', version: '2.0' };
    Object.assign(get('1.3.4'), { status, method: 'automated' });
  });
  for (const status of ['fail', 'manual-needed']) {
    write(`${FEATURE}/accessibility/1.json`, result(status));
    assert.deepEqual(reportsOf(root), []);
  }
  assertError(t, 'accessibility/1.json', result('pass'), /1\.3\.4.*checks only a part/);
  const byAxe = accessibility((report, get) => {
    report.tool.name = '@axe-core/playwright';
    Object.assign(get('1.3.4'), { status: 'fail', method: 'automated' });
  });
  assertError(t, 'accessibility/1.json', byAxe, /1\.3\.4.*axe-core has no rule/);
});

test('a design that was recorded as a pass while its report has a fail is a note', (t) => {
  const { root, write, prove } = setup(t);
  const file = `${FEATURE}/accessibility/1.json`;
  const design = (status) => accessibility((report, get) => {
    report.target = 'design';
    get('1.4.3').status = status;
  });
  const record = (verdict) => prove('accessibility-design', { verdict, report: { path: file, sha256: 'sha256:x' } });
  write(file, design('fail'));
  assert.deepEqual(reportsOf(root), []);
  record('fail');
  assert.deepEqual(reportsOf(root), []);
  record('pass');
  const [note, ...others] = reportsOf(root);
  assert.deepEqual([note.severity, note.file, others], ['note', file, []]);
  assert.match(note.message, /1\.4\.3.*"pass"/);
  write(file, design('manual-needed'));
  assert.deepEqual(reportsOf(root), []);
  // Only the last result counts.
  write(file, design('fail'));
  record('fail');
  assert.deepEqual(reportsOf(root), []);
});

test('an unusable report is an error', (t) => {
  assertError(t, 'accessibility/1.json', accessibility((report, get) => { get('1.1.1').note = ''; }), /note/);
  assertError(t, 'accessibility/1.json', accessibility((report, get) => { get('1.1.1').status = 'incomplete'; }), /manual-needed/);
  assertError(t, 'accessibility/1.json', '{', /JSON/);
  assertError(t, 'accessibility/1.json', accessibility((report) => { report.feature = 'other'; }), /feature "other"/);
  assertError(t, 'accessibility/latest.json', accessibility(), /number/);
});

test('only the newest report of the design and of the app counts', (t) => {
  const { root, write } = setup(t);
  const short = (target) => accessibility((report) => { report.target = target; report.criteria.pop(); });
  write(`${FEATURE}/accessibility/2.json`, short('app'));
  write(`${FEATURE}/accessibility/10.json`, accessibility());
  assert.deepEqual(reportsOf(root), []);
  write(`${FEATURE}/accessibility/3.json`, short('design'));
  assert.deepEqual(reportsOf(root).map(({ file }) => path.basename(file)), ['3.json']);
  write(`${FEATURE}/accessibility/3.json`, accessibility((report) => Object.assign(report, { target: 'design', looked: [] })));
  assert.deepEqual(reportsOf(root).map(({ file }) => path.basename(file)), ['3.json']);
  write(`${FEATURE}/accessibility/1.json`, '{');
  assert.equal(reportsOf(root).length, 1);
});

test('a picture proves no pass', (t) => {
  assertError(t, 'accessibility/1.json', accessibility((report) => { report.looked = [{ state: 'default', as: 'image' }]; }),
    /55 criteria.*only pictures/);
  const { root, write } = setup(t);
  write(`${FEATURE}/accessibility/1.json`, accessibility((report) => { report.looked.push({ state: 'error', as: 'image' }); }));
  assert.deepEqual(reportsOf(root), []);
});

const revisionOf = (artboard, sha256) => ({
  schema: 'ux/design-revision@1', feature: 'checkout', request: 1, at: '2026-05-04T09:00:00Z', source: 'pay', fidelity: 'image', open: [],
  files: [{ path: 'files/pay.png', sha256 }], outside: [], absent: [], leftOut: [],
  artboards: { matched: [artboard], missing: [], duplicate: [], unknown: [] },
});

test('a report about a design that came back only as pictures cannot say that it looked at HTML', (t) => {
  const { root, write, editNode } = setup(t);
  const revision = `${FEATURE}/design-requests/1/revisions/1`;
  const picture = Buffer.from([137, 80, 78, 71, 0]);
  const file = path.join(root, revision, 'files/pay.png');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, picture);
  const artboard = { name: 'pay/default', files: ['files/pay.png'], fidelity: 'image', open: ['tokens', 'semantics', 'interaction'] };
  write(`${revision}/revision.json`, revisionOf(artboard, hashBuffer(picture)));
  editNode('design.json', 'PROTO-pay-aaaa', { files: [`${revision}/files/pay.png`] });
  const design = accessibility((report) => Object.assign(report, { target: 'design', looked: [{ state: 'default', as: 'html' }] }));
  write(`${FEATURE}/accessibility/1.json`, design);
  assert.match(reportsOf(root)[0]?.message ?? '', /only pictures/);
  // The app that was built from it is not a picture.
  write(`${FEATURE}/accessibility/1.json`, accessibility());
  assert.deepEqual(reportsOf(root), []);
});

// ---- usability results

test('a simulated result in a file named real- is an error, and the other way round', (t) => {
  assertError(t, 'usability/real-1.json', simulated(), /"simulated".*simulated-<n>\.json/);
  assertError(t, 'usability/simulated-1.json', real(), /"real".*real-<n>\.json/);
});

test('a result under another name is an error', (t) => {
  assertError(t, 'usability/results.json', real(), /real-<n>\.json.*simulated-<n>\.json/);
});

test('a simulated result has no people and no times, and a real one has people', (t) => {
  const [walked] = simulated().results;
  assertError(t, 'usability/simulated-1.json', simulated({ results: [{ ...walked, person: 'person 1' }] }), /nobody took part/);
  assertError(t, 'usability/simulated-1.json', simulated({ results: [{ ...walked, seconds: 12 }] }), /nobody took part/);
  const [met] = real().results;
  assertError(t, 'usability/real-1.json', real({ results: [{ ...met, person: undefined }] }), /"person"/);
  assertError(t, 'usability/real-1.json', real({ source: undefined }), /"source"/);
});

test('results name nobody', (t) => {
  const [met] = real().results;
  assertError(t, 'usability/real-1.json', real({ results: [{ ...met, person: 'Maria' }] }), /person \[1-9\]/);
  assertError(t, 'usability/real-1.json', real({ results: [{ ...met, seen: 'Write to maria@example.org' }] }), /email address/);
  assertError(t, 'usability/real-1.json', real({ results: [{ ...met, name: 'Maria' }] }), /name.*not allowed/);
});

test('a result belongs to a task that is there', (t) => {
  assertError(t, 'usability/simulated-1.json', simulated({ results: [{ ...simulated().results[0], task: 'task 7' }] }), /"task 7"/);
});
