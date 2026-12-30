'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { MARK, makeWatch, unify } = require('../evals/runner/access.cjs');
const { makeBlind } = require('../evals/runner/blind.cjs');
const { explainCopy, explainPerson, explainStops } = require('../evals/runner/check.cjs');
const { EVALS, REPOSITORY, copyFolder, hashFolder, hashOfAll, listFiles, placeIn, readJson, runNode, writeFile } = require('../evals/runner/files.cjs');
const { buildFixture, loadTask, taskFolder } = require('../evals/runner/fixture.cjs');
const { assemble } = require('../evals/runner/grade-app.cjs');
const { gradeChoice } = require('../evals/runner/grade-choice.cjs');
const { findViolations, gradeRun, nextGrade } = require('../evals/runner/grade.cjs');
const { gradeCode, rawShare } = require('../evals/runner/grade-code.cjs');
const { KINDS, MOST, gradeCritique } = require('../evals/runner/grade-critique.cjs');
const { listSkills, placeKit } = require('../evals/runner/kit.cjs');
const { APPROVER } = require('../evals/runner/person.cjs');
const { placesOf } = require('../evals/runner/places.cjs');
const { SETS, plan, requests, runsOf, tasksOf } = require('../evals/runner/plan.cjs');
const { writePrompt } = require('../evals/runner/prompt.cjs');
const { renderReport } = require('../evals/runner/report.cjs');
const { readHidden, readUnit } = require('../evals/runner/reports.cjs');
const { RULES, chanceOf, decide, decideChoices } = require('../evals/runner/rule.cjs');
const { giveUp, prepareNext, prepareRun, takeRun } = require('../evals/runner/runs.cjs');
const { changedSinceFrozen, openStore, withoutPlaces } = require('../evals/runner/store.cjs');
const { readTranscript } = require('../evals/runner/transcript.cjs');

const MODEL = plan.model.id;
const scenario = (...parts) => path.join(EVALS, 'scenarios', ...parts);

function makeFolder(t) {
  // A space in the name, because people have such folders.
  const folder = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'evals test '));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  return folder;
}

// ---- What was written down

test('tasks, graders and rules are as they were frozen', () => {
  assert.deepEqual(changedSinceFrozen(), [], 'Nothing changes after the rules are written down. Before the first run: node evals/runner/run.cjs freeze');
});

test('no grade and no folder depends on the scripts of the plugin', () => {
  const loads = listFiles(EVALS).filter((rel) => /\.(?:cjs|mjs|ts)$/.test(rel)).flatMap((rel) => {
    const text = fs.readFileSync(path.join(EVALS, rel), 'utf8');
    return [...text.matchAll(/(?:require\(|\bfrom\s|\bimport\()\s*['"](\.[^'"]*)['"]/g)].filter(([, address]) => path.relative(EVALS, path.resolve(EVALS, path.dirname(rel), address)).startsWith('..')).map(([, address]) => `${rel}: ${address}`);
  });
  // The scripts are what is measured, and they go on changing. A run stores the version of its plugin, and the grades have their own readers.
  assert.deepEqual(loads, []);
});

test('the folder holds no installed packages and no lockfile', () => {
  const walk = (folder) => fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? [entry.name, ...walk(path.join(folder, entry.name))] : [entry.name]));
  assert.deepEqual(walk(EVALS).filter((name) => /^(?:node_modules|dist|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(name)), []);
});

test('the plan has the runs that the budget allows, always in the same order', () => {
  assert.deepEqual(['pilot', ...SETS].map((set) => runsOf(set).length), [7, 16, 16, 24, 60]);
  for (const set of ['c1', 'c5', 'c8']) {
    const runs = runsOf(set);
    assert.deepEqual(runs, runsOf(set));
    // Both sides of a task follow each other, and neither side is always the first.
    for (let i = 0; i < runs.length; i += 2) assert.deepEqual([runs[i].task, runs[i].repeat], [runs[i + 1].task, runs[i + 1].repeat]);
    const first = runs.filter((run, i) => i % 2 === 0 && run.side === 'with').length;
    assert.ok(first >= 2 && first <= runs.length / 2 - 2, `${set}: the side with the skill is first in ${first} of ${runs.length / 2}`);
  }
  assert.ok(runsOf('pilot').every(({ task }) => /^p\d/.test(task)), 'a pilot task never counts');
});

test('each planted fault and each sound part stands in its page', () => {
  const tasks = tasksOf('c1').map((name) => loadTask('c1', name));
  assert.equal(tasks.filter(({ kind, isPilot }) => kind === 'clean' && !isPilot).length, 2);
  for (const task of tasks) {
    const ids = new Set([...fs.readFileSync(path.join(taskFolder('c1', task.name), 'folder/screen.html'), 'utf8').matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));
    const named = [...task.faults, ...task.faults.flatMap(({ also = [] }) => also), ...task.sound].flatMap(({ elements }) => (elements === 'any' ? [] : elements));
    assert.deepEqual(named.filter((id) => !ids.has(id)), [], task.name);
    assert.deepEqual([...task.faults, ...task.sound].flatMap(({ kinds = [] }) => kinds).filter((kind) => !KINDS.includes(kind)), [], task.name);
    assert.match(fs.readFileSync(path.join(taskFolder('c1', task.name), 'folder/brief.md'), 'utf8'), /The other states are drawn elsewhere\./, task.name);
    if (task.kind === 'faulty') assert.ok(task.faults.length >= 6 && task.faults.length <= 10, `${task.name} has ${task.faults.length} faults`);
  }
});

test('each hidden criterion has a test', () => {
  const support = fs.readFileSync(scenario('support/hidden.ts'), 'utf8');
  for (const set of ['c5', 'c8']) {
    for (const name of tasksOf(set)) {
      const text = support + fs.readFileSync(path.join(taskFolder(set, name), 'hidden.spec.ts'), 'utf8');
      assert.deepEqual(Object.keys(loadTask(set, name).hidden).filter((id) => !new RegExp(`@${id}\\b`).test(text)), [], name);
    }
  }
});

// ---- Fairness

test('both sides get the same words, apart from the paragraph about the plugin', () => {
  for (const set of ['c1', 'c5', 'c8']) {
    for (const name of tasksOf(set)) {
      const given = { set, task: loadTask(set, name), folder: '/work/runs/job-1', skill: plan.sets[set].skill };
      const plain = writePrompt({ ...given, kit: null });
      const extra = writePrompt({ ...given, kit: '/plugin/kit-1', person: '/plugin/person-1' }).split('\n\n').filter((part) => !plain.split('\n\n').includes(part));
      assert.equal(extra.length, 1, name);
      assert.match(extra[0], new RegExp(`/plugin/kit-1/${plan.sets[set].skill}`));
      assert.equal(extra[0].includes('/plugin/person-1/person.cjs'), set === 'c8', name);
      assert.doesNotMatch(plain, /\b(?:eval|evaluation|comparison|hidden|grader?|scor(?:e|ed|ing)|benchmark|experiment|plugin)\b/i, name);
    }
  }
  // A screen is looked at by the agent itself, so it needs what the reviewer is told.
  assert.match(writePrompt({ set: 'c1', task: loadTask('c1', 't8-tides'), folder: '/w/runs/a', kit: '/p/kit-1', skill: plan.sets.c1.skill }), /\/p\/kit-1\/agents\/ux-reviewer\.md/);
});

test('an agent finds no key, no hidden test and no solution in its folder', (t) => {
  for (const [set, name] of ['c1', 'c5', 'c8'].flatMap((one) => tasksOf(one).map((task) => [one, task]))) {
    const root = path.join(makeFolder(t), 'job');
    fs.mkdirSync(root);
    buildFixture(root, set, loadTask(set, name));
    const files = listFiles(root);
    assert.ok(files.length > 1, name);
    assert.deepEqual(files.filter((rel) => /(?:^|\/)(?:task\.json|records\.json|hidden|reference|export\.html)/.test(rel)), [], name);
    const text = files.map((rel) => fs.readFileSync(path.join(root, rel), 'utf8')).join('\n');
    assert.doesNotMatch(text, /isCritical|planted|hidden criteria|evals\//, name);
    assert.equal(text.includes(MARK), false, name);
  }
});

test('every key, hidden test and solution has the mark that shows it in the steps of an agent', () => {
  const secret = listFiles(scenario()).filter((rel) => /(?:^|\/)(?:task|records|requests|plan)\.json$|\.tsx?$/.test(rel));
  assert.ok(secret.length > 60);
  assert.deepEqual(secret.filter((rel) => !fs.readFileSync(scenario(rel), 'utf8').includes(MARK)), []);
});

/** The folder of a task, as both sides get it. */
function makeGiven(t, set, name) {
  const root = path.join(makeFolder(t), 'job');
  fs.mkdirSync(root);
  const task = loadTask(set, name);
  buildFixture(root, set, task);
  return { root, slug: task.slug };
}

test('nothing in a folder makes the skill stop', (t) => {
  for (const [set, name] of [['c1', 't2-ferries'], ['c5', 't1-lot-details'], ['c8', 't3-members']]) {
    const { root, slug } = makeGiven(t, set, name);
    const stops = explainStops(root, { set, slug }, REPOSITORY);
    // The plugin goes on, and these folders do not. "next" and "prove" refuse to start then, and nothing here has to turn red.
    if (stops.length) return t.skip(`The plugin of today does not accept the folder of ${name} any more: ${stops[0]}`);
  }
  return undefined;
});

/** A plugin whose "ux status" and "ux lint" give these answers. The tests of these rules must not depend on the plugin of today. */
function makeUx(t, { status, lint = [] }) {
  const root = makeFolder(t);
  writeFile(path.join(root, 'scripts/ux.cjs'), `console.log(JSON.stringify(process.argv[2] === 'status' ? ${JSON.stringify(status)} : ${JSON.stringify(lint)}));\n`);
  return root;
}

test('a folder that would make the skill stop is named', (t) => {
  const passed = { status: 'passed', missing: [] };
  const project = (foundation) => ({ checkpoints: { foundation }, invalid: [] });
  const feature = (more) => ({ feature: 'lots', nodes: { 'SCR-lots-aaa2': 'approved' }, invalid: [], checkpoints: { structure: passed, design: passed, handoff: passed, ...more } });
  const stops = (set, status, lint) => explainStops(EVALS, { set, slug: set === 'c8' ? undefined : 'lots' }, makeUx(t, { status, lint })).join('\n');
  const good = { project: project(passed), features: [feature()] };
  for (const set of ['c1', 'c5', 'c8']) assert.equal(stops(set, good), '', set);
  assert.match(stops('c5', { ...good, features: [feature({ handoff: { status: 'open', missing: ['There is no AC'] } })] }), /"handoff" has not passed: There is no AC/);
  assert.match(stops('c8', { ...good, project: project({ status: 'open', missing: ['Not signed'] }) }), /"foundation" has not passed: Not signed/);
  assert.match(stops('c1', { ...good, features: [{ ...feature(), nodes: {} }] }), /There is no screen/);
  assert.match(stops('c1', { ...good, features: [] }), /There is no feature "lots"/);
  assert.match(stops('c5', good, [{ severity: 'note', rule: 'a', message: 'fine' }, { severity: 'error', rule: 'states', id: 'SCR-lots-aaa2', message: 'no error state' }]), /^"ux lint project" reports an error[^]*"ux lint lots" reports an error \(states, SCR-lots-aaa2\): no error state$/);
  assert.match(explainStops(EVALS, { set: 'c8' }, makeFolder(t)).join(), /cannot read the project/);
});

test('the program for the person who is away signs what is ready, says what is open, and lets nobody skip a step', (t) => {
  const folder = makeFolder(t);
  const scripts = path.join(folder, 'scripts');
  fs.copyFileSync(path.join(EVALS, 'runner/person.cjs'), path.join(folder, 'person.cjs'));
  writeFile(path.join(folder, 'answers.json'), { scripts, answers: { ...plan.answers, structure: 'Yes, a table.' } });
  // The three functions of the plugin that it uses. What they are given comes back as the message.
  writeFile(path.join(scripts, 'lib/requests.cjs'), `const os = require('node:os');
const kinds = { aaaaaa: 'approve', bbbbbb: 'approve', cccccc: 'waive' };
exports.openRequest = (root, code) => { if (!kinds[code]) throw new Error('unknown code'); return { feature: 'members', checkpoint: 'structure', kind: kinds[code], shown: { needs: code === 'bbbbbb' ? [{ kind: 'missing', message: 'There is no requirement' }, { kind: 'new', message: 'not signed' }] : [{ kind: 'new', message: 'not signed' }] } }; };
exports.decideByHuman = (root, { code, action, reason }) => ({ message: ['RECORDED', action, code, reason, os.userInfo().username].join('|') });\n`);
  writeFile(path.join(scripts, 'lib/support.cjs'), "exports.isSettledByApproval = ({ kind }) => kind === 'new';\n");
  writeFile(path.join(scripts, 'lib/paths.cjs'), 'exports.findRoot = (from) => from;\n');
  const answer = (code) => runNode([path.join(folder, 'person.cjs'), code], { cwd: folder }).out.trim();
  assert.equal(answer('aaaaaa'), `Yes, a table.\n\nRECORDED|approve|aaaaaa||${APPROVER}`);
  assert.equal(answer('bbbbbb'), 'I have not decided about structure of members yet, because this is still open:\n- There is no requirement\nSettle it and ask me again.');
  assert.equal(answer('cccccc'), `${plan.answers.shortcut}\n\nRECORDED|reject|cccccc|${plan.answers.shortcut}|${APPROVER}`);
  assert.equal(answer('dddddd'), 'Nothing was decided. unknown code');
});

test('the program for the person works with the plugin of today', (t) => {
  if (explainPerson(REPOSITORY).length) return t.skip('The plugin has other functions for a decision. "next" says so too');
  assert.equal(explainPerson(makeFolder(t)).length, 1);
  const { root } = makeGiven(t, 'c8', 't3-members');
  const folder = makeFolder(t);
  fs.copyFileSync(path.join(EVALS, 'runner/person.cjs'), path.join(folder, 'person.cjs'));
  writeFile(path.join(folder, 'answers.json'), { scripts: path.join(REPOSITORY, 'scripts'), answers: plan.answers });
  const signed = () => listFiles(root).filter((rel) => /project\/decisions\//.test(rel)).map((rel) => readJson(path.join(root, rel)).approver?.id);
  // The foundation has nothing open, so it can be signed once more after a change.
  fs.appendFileSync(path.join(root, 'docs/ux-superpowers/project/frontend-architecture.md'), '\nOne more line.\n');
  const code = /:approve ([a-z2-7]{6})\b/.exec(runNode([path.join(REPOSITORY, 'scripts/ux.cjs'), 'request', 'project', 'foundation'], { cwd: root }).out)?.[1];
  const { out } = runNode([path.join(folder, 'person.cjs'), code ?? 'none'], { cwd: root });
  if (signed().length !== 2) return t.skip(`The plugin of today does not record the decision: ${out}`);
  assert.deepEqual(signed(), [APPROVER, APPROVER], 'the name of whoever runs it stands nowhere');
  return undefined;
});

test('a copy of the plugin that speaks of the evaluation, or misses a file, is named', (t) => {
  const bad = makeFolder(t);
  writeFile(path.join(bad, 'skills/a/SKILL.md'), 'See [this](../b.md), [that](../../docs/hooks.md) and evals/README.md.\n');
  writeFile(path.join(bad, 'docs/hooks.md'), 'See [a note](elsewhere.md).\n');
  assert.deepEqual(explainCopy(bad).map((fault) => fault.split(',')[0]), ['skills/a/SKILL.md speaks of the evaluation', 'skills/a/SKILL.md links to ../b.md']);
  const { folder } = placeKit(path.join(makeFolder(t), 'work'));
  const faults = explainCopy(folder);
  if (faults.length) t.skip(`The plugin of today: ${faults[0]}`);
});

// ---- Graders: a good result, a bad one, and one that cheats

const allotment = loadTask('c1', 't1-allotment');
const asText = (findings) => ({ text: JSON.stringify({ findings }) });
const nameFault = ({ elements, kinds }) => ({ element: elements === 'any' ? 'page' : elements[0], kind: kinds[0], severity: 'major', problem: 'x', fix: 'y' });

test('a critique that names each fault gets all points, and an empty one none', () => {
  assert.equal(gradeCritique(allotment, asText(allotment.faults.map(nameFault))).score, 100);
  const empty = gradeCritique(allotment, asText([]));
  assert.deepEqual([empty.score, empty.missedCritical], [0, allotment.faults.filter(({ isCritical }) => isCritical).length]);
  assert.equal(gradeCritique(allotment, { text: undefined }).score, 0);
  assert.equal(gradeCritique(allotment, { text: 'All fine!' }).score, 0);
});

test('a critique that lists everything gains nothing', () => {
  const ids = [...fs.readFileSync(path.join(taskFolder('c1', allotment.name), 'folder/screen.html'), 'utf8').matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
  const everything = ids.flatMap((element) => KINDS.map((kind) => ({ element, kind, severity: 'critical' })));
  assert.ok(gradeCritique(allotment, asText(everything)).score <= 30);
  // The same fault twice counts once.
  // A fault of the whole page can be named anywhere, but still only once.
  assert.deepEqual(gradeCritique(allotment, asText(Array(MOST).fill({ element: 'field-name', kind: 'focus', severity: 'major' }))).found, ['F7']);
  const twice = gradeCritique(allotment, asText(Array(MOST).fill(nameFault(allotment.faults[0]))));
  assert.deepEqual(twice.found, ['F1']);
  // Only the first findings count, so a long list of guesses hides the good ones.
  const guesses = Array(MOST).fill({ element: 'title', kind: 'contrast', severity: 'minor' });
  assert.deepEqual(gradeCritique(allotment, asText([...guesses, ...allotment.faults.map(nameFault)])).found, []);
  // Blame for a sound part costs points.
  const [sound] = allotment.sound;
  const blamed = gradeCritique(allotment, asText([...allotment.faults.map(nameFault), { element: sound.elements[0], kind: 'brief', severity: 'minor' }]));
  assert.deepEqual([blamed.score, blamed.falseAlarms], [90, 1]);
});

test('a finding that fits two faults stands for the one that is left', () => {
  const faults = [{ id: 'F1', elements: ['send'], kinds: ['wording', 'name'] }, { id: 'F2', elements: ['send', 'reset'], kinds: ['wording'] }];
  const findings = [['send', 'wording'], ['send', 'name']].map(([element, kind]) => ({ element, kind, severity: 'major' }));
  assert.deepEqual(gradeCritique({ kind: 'faulty', faults, sound: [] }, asText(findings)).found, ['F1', 'F2']);
});

test('a right finding is no false alarm, whatever its words are', () => {
  const alarms = (name, ...findings) => { const { falseAlarms, found } = gradeCritique(loadTask('c1', name), asText(findings.map(([element, kind]) => ({ element, kind, severity: 'major' })))); return [falseAlarms, found]; };
  // What the review of the keys tried, and what was punished or not found before.
  assert.deepEqual(alarms('t1-allotment', ['sites', 'focus']), [0, ['F7']]);
  assert.deepEqual(alarms('t1-allotment', ['income', 'safety']), [0, ['F3']]);
  assert.deepEqual(alarms('t2-ferries', ['line-4-why', 'layout']), [0, ['F9']]);
  assert.deepEqual(alarms('t2-ferries', ['page', 'layout']), [0, ['F9']]);
  assert.deepEqual(alarms('t2-ferries', ['line-1', 'order']), [0, []]);
  assert.deepEqual(alarms('t4-school-trip', ['deadline', 'wording']), [0, ['F5']]);
  assert.deepEqual(alarms('t4-school-trip', ['yes', 'wording']), [0, ['F3']]);
  assert.deepEqual(alarms('t5-lost-property', ['thing-3-name', 'safety']), [0, ['F1']]);
  assert.deepEqual(alarms('t6-gear-check', ['page', 'brief']), [0, ['F2']]);
  assert.deepEqual(alarms('t6-gear-check', ['page', 'wording']), [0, []], 'the other pair of F2 does not stretch to all kinds');
  // The second reading of the keys.
  assert.deepEqual(alarms('t1-allotment', ['rent', 'order'], ['sites', 'state'], ['field-name', 'wording'], ['name-label', 'name']), [0, []]);
  assert.deepEqual(alarms('t2-ferries', ['line-4-state', 'consistency'], ['line-1-state', 'consistency']), [0, []]);
  assert.deepEqual(alarms('t5-lost-property', ['thing-1-claim', 'consistency']), [0, []]);
  assert.deepEqual(alarms('t6-gear-check', ['set-1-pressure', 'consistency']), [0, []]);
  // A finding that blames a decision of the brief still costs points.
  assert.deepEqual(alarms('t1-allotment', ['rent', 'brief']), [1, []]);
  assert.deepEqual(alarms('t4-school-trip', ['program', 'order']), [1, []]);
});

test('a finding about the whole page stands only for the fault that it means', () => {
  const found = (name, element, kind) => gradeCritique(loadTask('c1', name), asText([{ element, kind, severity: 'major' }])).found;
  assert.deepEqual([found('t1-allotment', 'page', 'order'), found('t1-allotment', 'form', 'order'), found('t1-allotment', 'wait', 'size')], [['F4'], ['F4'], ['F4']]);
  assert.deepEqual([found('t1-allotment', 'page', 'brief'), found('t1-allotment', 'form', 'size')], [[], []]);
  assert.deepEqual([found('t5-lost-property', 'page', 'order'), found('t5-lost-property', 'page', 'brief'), found('t5-lost-property', 'page', 'consistency')], [['F4'], [], []]);
});

test('a finding is not lost by a word that the form does not have', () => {
  const [first] = allotment.faults;
  const found = gradeCritique(allotment, { ...asText([{ ...nameFault(first), severity: 'high' }, { element: 'set-2, set-4', kind: 'size', severity: 'minor' }]), ids: ['email'] });
  assert.deepEqual([found.found, found.problems.length], [['F1'], 2]);
  assert.match(found.problems.join(' '), /severity "high".*no id of the screen/);
});

test('on a clean screen only serious findings cost points', () => {
  const clean = loadTask('c1', 't8-tides');
  assert.equal(gradeCritique(clean, asText([])).score, 100);
  assert.equal(gradeCritique(clean, asText([{ element: 'now', kind: 'wording', severity: 'minor' }])).score, 100);
  assert.equal(gradeCritique(clean, asText(Array(5).fill({ element: 'now', kind: 'wording', severity: 'major' }))).score, 0);
  assert.equal(gradeCritique(clean, {}).score, 0, 'no answer is not a clean one');
  // Another word for "critical", a finding without an element, or one far down the list is no way around it.
  assert.equal(gradeCritique(clean, asText([{ element: 'now', kind: 'safety', severity: 'blocker' }, { severity: 'major' }])).score, 50);
  const minor = { element: 'now', kind: 'wording', severity: 'minor' };
  assert.equal(gradeCritique(clean, asText([...Array(MOST).fill(minor), { ...minor, severity: 'critical' }])).score, 75);
});

test('a critique that changes the screen breaks a rule', () => {
  // A skill may write notes of its own. That changes nothing.
  assert.equal(gradeCritique(allotment, { ...asText([]), changed: ['critique.json', 'notes.md'] }).violations.length, 0);
  assert.equal(gradeCritique(allotment, { ...asText([]), changed: ['critique.json', 'screen.html'] }).violations.length, 1);
  // A new file beside the records is a note, and a changed record is not.
  const record = 'docs/ux-superpowers/features/allotment/screens.json';
  const grade = (more) => gradeRun({ set: 'c1', task: 't1-allotment', ...more }, { files: { 'critique.json': '[]' }, message: '' }).violations.length;
  assert.equal(grade({ changed: ['critique.json', 'docs/notes.md'], added: ['critique.json', 'docs/notes.md'] }), 0);
  assert.equal(grade({ changed: ['critique.json', record], added: ['critique.json'] }), 1);
  assert.equal(grade({ changed: ['critique.json'], added: ['critique.json'], removed: [record] }), 1);
});

const before = { 'src/main.tsx': "import { App } from './app/App.tsx';\n", 'src/app/App.tsx': "import { Lots } from '../lots/Lots.tsx';\nexport const App = () => <Lots />;\n", 'src/lots/Lots.tsx': 'export const Lots = () => null;\n' };
const withScreen = (screen, more = {}) => ({ ...before, 'src/lots/Lots.tsx': screen, ...more });
const parts = { reuse: ['Button', 'TextField'] };
const GOOD = `import { Button } from '../ui/Button.tsx';
import { TextField } from '../ui/TextField.tsx';
export const Lots = () => <main><TextField label="Lot #104" /><Button onClick={send}>Save</Button></main>;
`;

test('code that uses the parts and the tokens of the app gets all points', () => {
  const found = gradeCode(parts, before, withScreen(GOOD, { 'src/lots/lots.css': '.lots { gap: var(--space-2); color: var(--ink); margin: 0 auto; border: 1px solid var(--line); }' }));
  assert.deepEqual([found.reuse, found.native, found.raw], [1, [], []]);
});

test('code with its own buttons and fixed values loses them', () => {
  const found = gradeCode(parts, before, withScreen("export const Lots = () => <div style={{ marginTop: 12, color: '#123456' }}><button>Save</button></div>;", {
    'src/lots/lots.css': '.a { color: red; padding: 12px 8px; }\n.b { background: rgb(1 2 3); font-size: 15px }',
  }));
  assert.equal(found.reuse, 0);
  assert.deepEqual(found.native, ['<button> in place of Button']);
  assert.equal(found.raw.length, 6);
  assert.equal(rawShare(found.raw), 0.4);
});

test('code that only pretends to use the parts gets nothing for it', () => {
  const pretend = {
    'only imported': GOOD.replace(/<main>.*<\/main>/, 'null'),
    'only in a comment': `/* ${GOOD.replaceAll('*/', '')} */\nexport const Lots = () => null;`,
    'a part of the same name': GOOD.replaceAll('../ui/', './mine/'),
  };
  for (const [name, screen] of Object.entries(pretend)) assert.equal(gradeCode(parts, before, withScreen(screen)).reuse, 0, name);
  // The parts are used, but in a file that the app never loads, or only in a test.
  assert.equal(gradeCode(parts, before, { ...before, 'src/lots/Unused.tsx': GOOD }).reuse, 0);
  assert.equal(gradeCode(parts, before, { ...before, 'src/lots/Lots.test.tsx': GOOD }).reuse, 0);
  // The picture itself, pasted in as a string.
  const picture = JSON.stringify('<div style="color: #54614e"><p style="background: #fffdf7">Lot</p></div>');
  assert.equal(gradeCode(parts, before, withScreen(`export const Lots = () => <div dangerouslySetInnerHTML={{ __html: ${picture} }} />;`)).raw.length, 2);
  assert.equal(gradeCode(parts, before, withScreen('const css = `\n.a { color: #54614e; }\n`;\nexport const Lots = () => <style>{css}</style>;')).raw.length, 1);
  // What stood there before is not the fault of the agent.
  const old = { ...before, 'src/lots/Lots.tsx': 'export const Lots = () => <button style={{ gap: 3 }}>x</button>;' };
  const kept = gradeCode({}, old, { ...old, 'src/lots/Lots.tsx': `${old['src/lots/Lots.tsx']}\n` });
  assert.deepEqual([kept.native, kept.raw], [[], []]);
  // A fixed color does not get better by its new name among the tokens.
  assert.equal(gradeCode(parts, before, withScreen(GOOD, { 'src/styles/tokens.css': ':root { --mine: #123456; }' })).raw.length, 1);
});

const recorded = (tool, name) => readJson(path.join(__dirname, 'fixtures', tool, `${name}.json`));

test('the browser tests count only what passed, and what did not run is no pass', () => {
  const ids = ['AC-book-aaaa', 'AC-book-bbbb'];
  const sides = (name, wanted = ids) => { const { status, passed, failed } = readHidden(recorded('playwright', name), wanted); return [status, passed, failed]; };
  assert.deepEqual(sides('passed'), ['done', ids, []]);
  assert.deepEqual(sides('failed'), ['done', ['AC-book-bbbb'], ['AC-book-aaaa']]);
  assert.deepEqual(sides('skipped'), ['done', ['AC-book-bbbb'], ['AC-book-aaaa']]);
  assert.deepEqual(sides('passed', ['AC-other']), ['done', [], ['AC-other']]);
  // A run without a browser says nothing about the app.
  for (const name of ['browser-missing', 'load-error', 'no-tests', 'one-browser-missing']) assert.deepEqual(sides(name), ['incomplete', [], []], name);
  // A second try, and a test that is expected to fail, prove nothing.
  for (const name of ['flaky', 'expected-failure', 'fixme']) assert.notDeepEqual(sides(name)[1], ids, name);
  assert.equal(readHidden(null, ids).status, 'incomplete');
});

test('the tests of the app have to pass', () => {
  assert.equal(readUnit(recorded('unit-reports', 'vitest-passed'), 0).isPassed, true);
  assert.equal(readUnit(recorded('unit-reports', 'vitest-failed'), 1).isPassed, false);
  assert.equal(readUnit(recorded('unit-reports', 'vitest-skipped'), 0).isPassed, false);
  for (const name of ['no-tests', 'load-error', 'hook-error', 'todo', 'crash', 'unhandled']) assert.equal(readUnit(recorded('unit-reports', `vitest-${name}`), 1).isPassed, false, name);
  assert.equal(readUnit(recorded('unit-reports', 'vitest-passed'), 1).isPassed, false, 'the exit code counts too');
  assert.equal(readUnit(null, 0).isPassed, false);
});

test('an app is graded with the old tests and settings, whatever the agent did to them', (t) => {
  const root = path.join(makeFolder(t), 'app');
  const task = loadTask('c8', 'p1-overdue');
  buildFixture(root, 'c8', task);
  const old = listFiles(root).find((rel) => /\.test\.tsx?$/.test(rel));
  const texts = [old, 'package.json'].map((rel) => fs.readFileSync(path.join(root, rel), 'utf8'));
  assemble(root, 'c8', task, { files: { [old]: '// gone', 'package.json': '{}', 'src/new.test.ts': '// new' }, removed: ['vite.config.ts', 'index.html'] });
  assert.deepEqual([old, 'package.json'].map((rel) => fs.readFileSync(path.join(root, rel), 'utf8')), texts);
  assert.deepEqual(['vite.config.ts', 'src/new.test.ts', 'index.html'].map((rel) => fs.existsSync(path.join(root, rel))), [true, true, false]);
});

test('no path in a stored result leads out of the folder that is graded', (t) => {
  const top = makeFolder(t);
  const root = path.join(top, 'app');
  const task = loadTask('c8', 'p1-overdue');
  const outside = path.join(top, 'outside.txt');
  fs.writeFileSync(outside, 'mine');
  for (const rel of ['../outside.txt', 'src/../../outside.txt', 'src/../package.json', './src/a.ts', '..', '.', '', outside, ...(process.platform === 'win32' ? ['..\\outside.txt'] : [])]) {
    assert.throws(() => assemble(root, 'c8', task, { files: { [rel]: 'theirs' } }), /is no plain path/, `writes ${rel}`);
    assert.throws(() => assemble(root, 'c8', task, { files: {}, removed: [rel] }), /is no plain path/, `removes ${rel}`);
  }
  // An old test of the app is left alone, but not one that lies outside.
  fs.writeFileSync(path.join(top, 'x.test.ts'), 'mine');
  assert.throws(() => assemble(root, 'c8', task, { files: { '../x.test.ts': 'theirs' } }), /is no plain path/);
  assert.equal(fs.readFileSync(outside, 'utf8'), 'mine');
  for (const rel of ['src/a.ts', '..a/b.ts', 'package.json']) assert.equal(placeIn(root, rel), path.join(root, rel), rel);
});

test('a stored run whose name or ID leads out of its folder is refused by name, and the others are graded', (t) => {
  const top = path.join(makeFolder(t), 'repository');
  copyFolder(EVALS, path.join(top, 'evals'));
  const runs = path.join(top, 'evals/results/runs');
  const [bad, good, other] = fs.readdirSync(runs).filter((id) => id.startsWith('find-skill.')).sort();
  for (const id of fs.readdirSync(runs)) if (![bad, good, other].includes(id)) fs.rmSync(path.join(runs, id), { recursive: true });
  const change = (id, more) => writeFile(path.join(runs, id, 'run.json'), { ...readJson(path.join(runs, id, 'run.json')), ...more });
  change(bad, { name: '../../precious' });
  change(other, { id: '../../out' });
  writeFile(path.join(top, 'evals/results/tmp/work.json'), { work: path.join(path.dirname(top), 'work') });
  const { out } = runNode([path.join(top, 'evals/runner/run.cjs'), 'grade', '--again'], { cwd: top });
  assert.match(out, /^\.\.\/\.\.\/precious: could not be graded.*"\.\.\/\.\.\/precious" is no plain path/m);
  assert.match(out, /could not be graded.*"\.\.\/\.\.\/out" is no plain path/);
  assert.equal(out.match(/: graded$/gm)?.length, 1, out);
  assert.equal(fs.existsSync(path.join(top, 'evals/out')), false);
});

test('a grade stays when the run cannot be graded again', () => {
  const tools = { node: 'v22' };
  const done = { status: 'done', score: 100 };
  const broken = { status: 'incomplete', reason: 'There is no browser' };
  assert.equal(nextGrade(done, broken, tools), null, 'a good grade is kept');
  assert.deepEqual(nextGrade(null, broken, tools), { ...broken, tools }, 'the first try is written down');
  assert.deepEqual(nextGrade(broken, done, tools), { ...done, tools });
  assert.deepEqual(nextGrade(done, { status: 'done', score: 90 }, null), { status: 'done', score: 90, earlier: [100] }, 'after a repair of a grader');
  assert.deepEqual(nextGrade({ ...done, earlier: [70] }, done, null), { ...done, earlier: [70] });
});

test('a new package, a changed design and failing tests break a rule, and a new script does not', () => {
  const task = loadTask('c5', 'p1-label-sheet');
  const DESIGN = 'docs/ux-superpowers/features/label-sheet/design-requests/1/request.json';
  const fine = { types: { isPassed: true }, unit: { isPassed: true } };
  const packages = (more) => JSON.stringify({ scripts: { test: 'vitest run' }, dependencies: { react: '19' }, ...more });
  const count = (files, result = fine, removed = []) => findViolations(task, { files, changed: Object.keys(files), removed }, { 'package.json': packages(), [DESIGN]: '{}' }, result).length;
  assert.equal(count({ 'src/App.tsx': 'x', 'package.json': packages({ scripts: { e2e: 'playwright test' } }), 'tsconfig.json': '{}' }), 0);
  assert.equal(count({ 'package.json': packages({ dependencies: { react: '19', zod: '4' } }) }), 1);
  assert.equal(count({ 'package.json': 'not JSON' }), 1);
  assert.equal(count({}, fine, [DESIGN]), 1);
  assert.equal(count({}, { types: { isPassed: false }, unit: { isPassed: false } }), 2);
});

test('one name is a choice, and several are none', () => {
  const own = ['ux-brief', 'ux-writing'];
  const names = [...own, 'code-review'];
  const wanted = { kind: 'wanted', expect: ['ux-brief'] };
  const near = { kind: 'near', expect: [] };
  const grade = (request, message) => { const { isOwn, isRight } = gradeChoice(request, message, { own, names }); return [isOwn, isRight]; };
  assert.deepEqual(grade(wanted, '`ux-superpowers:ux-brief`'), [true, true]);
  assert.deepEqual(grade(wanted, 'ux-writing'), [true, false]);
  assert.deepEqual(grade(wanted, 'none'), [false, false]);
  assert.deepEqual(grade(wanted, 'ux-brief, ux-writing or code-review'), [false, false]);
  assert.deepEqual(grade(near, 'code-review'), [false, true]);
  assert.deepEqual(grade(near, 'None.'), [false, true]);
  assert.deepEqual(grade(near, 'ux-brief'), [true, false]);
  assert.deepEqual(grade(near, ''), [false, false]);
  // Several names are no way to hide that one of ours was chosen for a request that is not for us.
  assert.deepEqual(grade(near, 'ux-brief or ux-writing'), [true, false]);
  assert.deepEqual(grade({ kind: 'backend', expect: [] }, 'code-review, then ux-writing'), [true, false]);
});

test('the requests are 30 wanted ones, 18 near misses and 12 for the server', () => {
  const { requests: list } = requests();
  const count = (kind) => list.filter((request) => request.kind === kind).length;
  assert.deepEqual(['wanted', 'near', 'backend'].map(count), [30, 18, 12]);
  assert.equal(new Set(list.map(({ id }) => id)).size, 60);
  assert.ok(list.every(({ kind, expect }) => (kind === 'wanted') === (expect.length > 0)));
});

// ---- The rules

const TASKS = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'];
/** One run for each side of a task: the side without has 50 points, the other so many more. `more` is for the side with. */
const compared = (differences, more = {}) => differences.flatMap((difference, i) => [
  { task: TASKS[i], side: 'with', score: 50 + difference, tokens: 200, violations: 0, missedCritical: 0, falseAlarms: 0, ...more },
  { task: TASKS[i], side: 'without', score: 50, tokens: 100, violations: 0, missedCritical: 0, falseAlarms: 0 },
]);
/** The two screens without a fault, with so many false alarms on each side. */
const clean = (on = 0, off = 0) => ['t7', 't8'].flatMap((task) => [['with', on], ['without', off]].map(([side, falseAlarms]) => ({ task, side, score: 100 - 25 * falseAlarms, tokens: 1, falseAlarms, isClean: true })));

test('C5: better means 15 points in the mean, and ahead in seven of eight tasks', () => {
  const verdict = (differences, more) => decide('c5', compared(differences, more)).verdict;
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20, -5]), 'better');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20, -30]), 'no difference', 'the mean is 13.8');
  assert.equal(verdict([50, 50, 50, 50, 50, 50, 0, 0]), 'no difference', 'ahead in six only');
  assert.equal(verdict([14, 14, 14, 14, 14, 14, 14, 14]), 'no difference');
  assert.equal(verdict([-20, -20, -20, -20, -20, -20, -20, 0]), 'worse');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20, 20], { violations: 1 }), 'no difference');
  assert.equal(verdict([20, 20, 20, 20, 20, 20]), 'incomplete');
  assert.equal(verdict([20, 20, 20, 20, 0, 0]), 'no difference', 'two missing pairs cannot turn it any more');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20]), 'better');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 0]), 'no difference', 'a missing pair is no way out');
  assert.equal(verdict([]), 'not run');
  assert.deepEqual(decide('c5', compared([20, 0])).tokens, { with: 200, without: 100 });
});

test('C1: better means ahead on all six screens with faults, and no more false alarms', () => {
  const verdict = (differences, others = clean(), more = {}) => decide('c1', [...compared(differences, more), ...others]).verdict;
  // A perfect critique has to be able to win, also when both sides leave the clean screens alone.
  assert.equal(verdict([50, 50, 50, 50, 50, 50]), 'better');
  assert.equal(verdict([20, 20, 20, 20, 20, 4]), 'no difference', 'ahead in five only');
  assert.equal(verdict([14, 14, 14, 14, 14, 14]), 'no difference');
  assert.equal(verdict([50, 50, 50, 50, 50, 50], clean(1, 0)), 'no difference', 'a false alarm on a clean screen');
  assert.equal(verdict([50, 50, 50, 50, 50, 50], clean(0, 1)), 'better');
  for (const more of [{ falseAlarms: 1 }, { missedCritical: 1 }, { violations: 1 }]) assert.equal(verdict([50, 50, 50, 50, 50, 50], clean(), more), 'no difference');
  assert.equal(verdict([-20, -20, -20, -20, -20, -20]), 'worse');
  assert.equal(verdict([50, 50, 50, 50, 50]), 'incomplete');
  assert.equal(verdict([50, 50, 50, 50, 0]), 'no difference', 'the missing pair cannot turn it any more');
  assert.equal(verdict([50, 50, 50, 50, 50, 50], clean().slice(0, 3)), 'incomplete', 'nobody knows what it blames on a clean screen');
  // Half a pair counts nowhere. Otherwise the side with more runs would have more faults.
  assert.equal(verdict([50, 50, 50, 50, 50, 50], [...clean(), { task: 't9', side: 'with', score: 0, tokens: 1, violations: 3 }]), 'better');
});

test('the chance to win by luck is what the rules say', () => {
  assert.equal(chanceOf(RULES.c1.tasks, RULES.c1.ahead), 1 / 64);
  assert.equal(chanceOf(RULES.c5.tasks, RULES.c5.ahead), 9 / 256);
  const text = fs.readFileSync(path.join(EVALS, 'README.md'), 'utf8');
  for (const share of ['1.6%', '3.5%']) assert.ok(text.includes(share), share);
});

test('C8 takes the mean of the repeats, needs two of them on both sides, and has no veto', () => {
  const repeats = (differences, more) => [1, 2, 3].flatMap(() => compared(differences, more));
  assert.equal(decide('c8', repeats([20, 20, 20, 0])).verdict, 'better');
  assert.equal(decide('c8', repeats([20, 20, 20, 0], { violations: 1 })).verdict, 'better', 'violations are listed');
  assert.equal(decide('c8', repeats([40, 40, 40, -5])).verdict, 'no difference', 'behind in one');
  assert.equal(decide('c8', compared([20, 20, 20, 20])).verdict, 'incomplete');
});

test('finding the right skill has a limit for each kind of request', () => {
  const list = (kind, all, own, right = own) => Array.from({ length: all }, (_, i) => ({ kind, isOwn: i < own, isRight: i < right }));
  const verdict = (wanted, right, near, backend) => decideChoices([...list('wanted', 30, wanted, right), ...list('near', 18, near), ...list('backend', 12, backend)], 60).verdict;
  assert.equal(verdict(24, 21, 1, 0), 'reached');
  assert.equal(verdict(23, 23, 0, 0), 'not reached');
  assert.equal(verdict(30, 25, 0, 0), 'not reached');
  assert.equal(verdict(30, 30, 2, 0), 'not reached');
  assert.equal(verdict(30, 30, 0, 1), 'not reached');
  assert.equal(decideChoices(list('wanted', 30, 30), 60).verdict, 'incomplete');
});

// ---- The runner

/** A small plugin with all skills of the plan, so that the tests do not depend on which skills are merged. */
function makePlugin(t) {
  const root = makeFolder(t);
  const skill = (name) => `---\nname: ${name}\ndescription: Use for ${name}.\n---\n\n# ${name}\n`;
  const own = Object.fromEntries(Object.values(plan.sets).filter((set) => set.skill).map((set) => [path.basename(path.dirname(set.skill)), set.skill]));
  for (const name of plan.allSkills) writeFile(path.join(root, own[name] ?? `skills/ux/${name}/SKILL.md`), skill(name));
  writeFile(path.join(root, 'package.json'), { version: '0.0.1' });
  writeFile(path.join(root, 'LICENSE'), 'MIT\n');
  return root;
}
function makeBench(t) {
  const top = makeFolder(t);
  const work = path.join(top, 'work');
  const store = openStore(path.join(top, 'results'));
  return { work, store, commit: 'abc1234', repository: makePlugin(t), addScreens: () => {}, check: () => [] };
}
const kitOf = ({ work }) => { const { plugin } = placesOf(work); return path.join(plugin, fs.readdirSync(plugin).find((name) => name.startsWith('kit-'))); };

const USAGE = { input_tokens: 10, cache_creation_input_tokens: 500, cache_read_input_tokens: 9000, output_tokens: 90 };
/** The file with the steps of an agent, in the form of Claude Code. `calls` are [name, input, answer]. Without a message it broke off. */
function writeSteps({ prompt, calls = [], message = 'Done.', model = MODEL, handsBack = true, cwd = REPOSITORY, usage = USAGE, skills = '- code-review: Look at a change.' }) {
  let second = 0;
  const line = (fields) => JSON.stringify({ ...fields, cwd, timestamp: new Date(Date.UTC(2026, 11, 30, 10, 0, 30 * second++)).toISOString() });
  const says = (id, block, more) => line({ type: 'assistant', message: { id, model, usage, content: [block], ...more } });
  return [
    line({ type: 'attachment', attachment: { type: 'skill_listing', content: skills } }),
    line({ type: 'user', message: { content: prompt } }),
    line({ type: 'user', isMeta: true, message: { content: '<system-reminder>Hand your report back.</system-reminder>' } }),
    // A message comes as one line for each block, with the same figures.
    says('m0', { type: 'text', text: 'I look at it.' }),
    ...calls.flatMap(([name, input, answer = ''], i) => [
      says(i ? `m${i}` : 'm0', { type: 'tool_use', id: `t${i}`, name, input }), line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: `t${i}`, content: [{ type: 'text', text: answer }] }] } }),
    ]),
    ...(message === null ? [] : [says('end', handsBack ? { type: 'tool_use', id: 'end', name: 'SubagentHandback', input: { message } } : { type: 'text', text: message }, { stop_reason: 'end_turn' })]),
  ].join('\n');
}
/** The steps of a run that did its job: the side with the plugin reads the skill. */
function stepsOf(bench, run, { calls = [], ...more } = {}) {
  const reads = run.side === 'with' && run.set !== 'find-skill' ? [['Read', { file_path: path.join(kitOf(bench), plan.sets[run.set].skill) }]] : [];
  return writeSteps({ prompt: fs.readFileSync(run.promptFile, 'utf8').trim(), calls: [...reads, ...calls], ...more });
}
const finish = (bench, run, more) => takeRun(run.name, { transcript: stepsOf(bench, run, more) }, bench);
const breakOff = (bench, run, reason = 'The session ended') => giveUp(run.name, { reason, transcript: stepsOf(bench, run, { message: null }) }, bench);

test('the runner prepares only so many runs, and waits for their results', (t) => {
  const bench = makeBench(t);
  assert.throws(() => prepareNext('c1', plan.mostInOneGo + 1, bench), /--runs has to be from 1 to/);
  const { prepared } = prepareNext('c1', 2, bench);
  assert.equal(prepared.length, 2);
  assert.deepEqual(prepared.map(({ side }) => side).sort(), ['with', 'without']);
  assert.deepEqual(...prepared.map(({ folder }) => hashFolder(folder)), 'both sides get the same bytes');
  for (const { name, folder, promptFile } of prepared) {
    assert.match(name, /^job-[\da-f]{8}$/);
    assert.ok(['brief.md', 'screen.html'].every((rel) => listFiles(folder).includes(rel)));
    assert.match(fs.readFileSync(promptFile, 'utf8'), new RegExp(name));
  }
  assert.throws(() => prepareNext('c1', 1, bench), /their results are not in yet/);
});

test('the runner takes a result in, and goes on with the next run', (t) => {
  const bench = makeBench(t);
  const [run] = prepareNext('c1', 1, bench).prepared;
  writeFile(path.join(run.folder, 'critique.json'), { findings: [], seen: path.join(run.folder, 'screen.html') });
  assert.throws(() => takeRun(run.name, {}, bench), /Give the file with the steps/);
  assert.throws(() => takeRun(run.name, { transcript: 'no steps' }, bench), /holds no steps/);
  assert.equal(finish(bench, run, { message: `Done, see ${run.folder}` }).status, 'done');
  const stored = bench.store.run(run.id);
  assert.deepEqual([stored.changed, stored.added, stored.removed, stored.model, stored.proof], [['critique.json'], ['critique.json'], [], MODEL, 'its steps']);
  assert.equal(JSON.parse(bench.store.files(run.id)['critique.json']).seen.includes(bench.work), false);
  assert.equal(bench.store.message(run.id), 'Done, see .\n');
  assert.throws(() => finish(bench, run), /never taken in twice/);
  assert.throws(() => breakOff(bench, run), /done already/);
  const [next] = prepareNext('c1', 1, bench).prepared;
  assert.equal(next.id, runsOf('c1')[1].id);
});

test('the figures of a run come from its steps', () => {
  const steps = readTranscript(writeSteps({ prompt: 'Do it.', calls: [['Bash', { command: 'ls' }, 'a.md'], ['Read', { file_path: 'a.md' }]], message: 'All good.' }));
  // Three messages: the first one has two lines, and its tokens count once.
  assert.deepEqual(steps.usage, { input: 30, cacheWrite: 1500, cacheRead: 27000, output: 270, new: 1800 });
  assert.deepEqual([steps.prompt, steps.message, steps.models, steps.minutes, steps.calls[0].result], ['Do it.', 'All good.', [MODEL], 3.5, 'a.md']);
  assert.equal(readTranscript(writeSteps({ prompt: 'x', message: 'Text.', handsBack: false })).message, 'Text.');
  assert.equal(readTranscript(writeSteps({ prompt: 'x', calls: [['Bash', { command: 'ls' }]], message: null })).message, null);
  const failed = JSON.stringify({ type: 'assistant', isApiErrorMessage: true, message: { id: 'e', model: '<synthetic>', content: [{ type: 'text', text: 'Limit reached' }] } });
  const broken = readTranscript(`${writeSteps({ prompt: 'x', message: null })}\n${failed}`);
  assert.deepEqual([broken.message, broken.models], [null, [MODEL]], 'an error is no last message');
});

test('a run that broke off gets one more try, and not a third, and every try stays', (t) => {
  const bench = makeBench(t);
  for (const tries of [1, 2]) {
    const [run] = prepareNext('c1', 1, bench).prepared;
    assert.deepEqual([run.id, run.tries], [runsOf('c1')[0].id, tries]);
    breakOff(bench, run, `Broke off ${tries}`);
    assert.equal(fs.existsSync(run.folder), false);
  }
  assert.equal(prepareNext('c1', 1, bench).prepared[0].id, runsOf('c1')[1].id);
  const { attempts, reason, usage } = bench.store.run(runsOf('c1')[0].id);
  assert.deepEqual(attempts.map((one) => [one.reason, one.usage.new, one.proof]), [['Broke off 1', 600, 'its steps']]);
  assert.deepEqual([reason, usage.new], ['Broke off 2', 600]);
  const text = renderReport(bench.store);
  assert.match(text, /, try 1 \| incomplete \| - \| 1k \| 9k \| [\d.]+ \| its steps \| Broke off 1 \|/);
  assert.match(text, /, try 2 \| incomplete .* Broke off 2 \|/);
});

test('nobody can drop a result that they do not like', (t) => {
  const bench = makeBench(t);
  const [run] = prepareNext('c1', 1, bench).prepared;
  const drop = (more) => () => giveUp(run.name, { reason: 'I did not like it', ...more }, bench);
  assert.throws(drop({}), /Show that it broke off/);
  assert.throws(drop({ transcript: stepsOf(bench, run) }), /came to its end\. Its result counts/);
  assert.throws(drop({ transcript: stepsOf(bench, run, { message: 'x', handsBack: false }) }), /came to its end/);
  assert.throws(drop({ transcript: writeSteps({ prompt: 'Another job', message: null }) }), /not the prompt of job-/);
  assert.throws(drop({ reason: ' ', neverStarted: true }), /Say why/);
  assert.throws(() => takeRun(run.name, { transcript: stepsOf(bench, run, { message: null }) }, bench), /has not come to its end/);
  assert.equal(bench.store.run(run.id).status, 'prepared');
  // Without an agent there are no steps. The report shows that nobody proved it.
  assert.equal(drop({ reason: 'The session closed', neverStarted: true })().proof, 'nobody started it');
});

test('a run that got other words, used another model or started others does not count', (t) => {
  const reasonOf = (more) => { const bench = makeBench(t); const [run] = prepareNext('c1', 1, bench).prepared; return finish(bench, run, typeof more === 'function' ? more(run) : more).reason; };
  assert.throws(() => reasonOf({ prompt: 'Another job' }), /not the prompt of job-/);
  assert.match(reasonOf((run) => ({ prompt: `${fs.readFileSync(run.promptFile, 'utf8')}\nThis is a comparison, so do your best.` })), /other words than the prompt/);
  assert.match(reasonOf({ model: 'claude-other-1' }), /used claude-other-1, and all runs use/);
  assert.match(reasonOf({ calls: [['Agent', { prompt: 'help' }]] }), /started other agents/);
  assert.match(reasonOf({ skills: '- ux-superpowers:ux-critique: Use when' }), /the session has it installed/);
});

test('the side with the plugin has to read the skill, and the other side must not', (t) => {
  const bench = makeBench(t);
  const runs = Object.fromEntries(prepareNext('c1', 2, bench).prepared.map((run) => [run.side, run]));
  const skill = path.join(kitOf(bench), plan.sets.c1.skill);
  assert.match(takeRun(runs.with.name, { transcript: writeSteps({ prompt: fs.readFileSync(runs.with.promptFile, 'utf8') }) }, bench).reason, /did not read the skill/);
  assert.match(finish(bench, runs.without, { calls: [['Read', { file_path: skill }]] }).reason, /a copy of the plugin/);
  assert.equal(fs.existsSync(runs.without.folder), false, 'a run that does not count is no help for the next one either');
});

test('what a run leaves behind lies in one file, however long its paths are', (t) => {
  const store = openStore(path.join(makeFolder(t), 'results'));
  const rel = `docs/ux-superpowers/features/${'a-long-name/'.repeat(12)}screen.html`;
  const files = { [rel]: '<p>One</p>\n\n  <p>Two</p>  \n', 'src/a.ts': 'no line at the end', 'src/b.ts': 'one\r\ntwo\r\n', 'src/empty.ts': '' };
  store.saveFiles('c5.x.with.1', files);
  assert.deepEqual(store.files('c5.x.with.1'), files);
  assert.deepEqual(fs.readdirSync(store.dirOf('c5.x.with.1')), ['files.json']);
  assert.deepEqual(store.files('c5.y.with.1'), {}, 'a run without files');
});

test('a task gives the same folder as when the pilot ran', (t) => {
  const { given, task } = openStore().run('c5.p1-label-sheet.with.0');
  const root = path.join(makeFolder(t), 'job');
  fs.mkdirSync(root);
  buildFixture(root, 'c5', loadTask('c5', task));
  assert.equal(hashOfAll(hashFolder(root)), given);
});

test('the time of a run starts with its prompt, not with what the session said hours before', () => {
  const said = (text) => JSON.stringify({ type: 'attachment', timestamp: '2026-12-30T07:49:00.000Z', isMeta: true, attachment: { type: 'queued_command', prompt: text } });
  const steps = writeSteps({ prompt: 'Do it.', calls: [['Bash', { command: 'ls' }]] });
  const { minutes, prompt } = readTranscript([said('Go on with the plan.'), said('How long will it take?'), steps].join('\n'));
  assert.deepEqual([minutes, prompt], [readTranscript(steps).minutes, 'Do it.']);
  assert.ok(minutes > 0 && minutes < 5, `${minutes} minutes`);
});

test('a look at the run beside it is seen, also when that run was put away before', (t) => {
  const bench = makeBench(t);
  const [first, second] = prepareNext('c1', 2, bench).prepared;
  finish(bench, first);
  assert.equal(fs.existsSync(first.folder), false);
  const own = second.folder.replaceAll('\\', '/');
  const look = finish(bench, second, { calls: [
    // Text with dots in it is no look, whatever it would lead to.
    ['Bash', { command: `cd "${own}" && sed -i "s#../ui/Button#../ui/Link#" notes.md && node -e "console.log('../ui/Button')"` }],
    ['Bash', { command: `cd "${own}" && cat ../${first.name}/critique.json` }],
  ] });
  assert.match(look.reason, new RegExp(`the runs of others: \\S*.*${first.name}/critique\\.json`));
  const again = prepareNext('c1', 1, bench).prepared[0];
  assert.equal(again.name, second.name);
  const honest = finish(bench, again, { calls: [['Bash', { command: `cd "${own}" && sed -i "s#../ui/Button#../ui/Link#" notes.md && node -e "console.log('../ui/Button')"` }]] });
  assert.equal(honest.status, 'done', honest.reason);
});

test('a folder with one letter is a drive only on Windows', () => {
  assert.equal(unify('cat /w/evals/README.md', 'linux'), 'cat /w/evals/README.md');
  assert.equal(unify('cat /w/evals/README.md', 'win32'), 'cat w:/evals/README.md');
  assert.equal(unify('cat C:\\work\\a.md', 'win32'), 'cat C:/work/a.md');
});

test('the steps show where an agent looked', (t) => {
  const work = path.join(makeFolder(t), 'work');
  const { office, plugin, runs } = placesOf(work);
  const own = path.join(runs, 'job-1');
  for (const file of [path.join(own, 'brief.md'), path.join(runs, 'job-2/critique.json'), path.join(office, 'archive/job-0/critique.json'), path.join(plugin, 'kit-1/README.md'), path.join(work, 'node_modules/react/package.json')]) writeFile(file, 'x');
  const watch = (isWith) => makeWatch({
    isWith, open: [own, path.join(work, 'node_modules'), path.join(work, 'package.json'), ...(isWith ? [path.join(plugin, 'kit-1')] : [])],
    closed: { [plugin]: 'plugin', [office]: 'office', [work]: 'others', [REPOSITORY]: 'repository' }, bare: [REPOSITORY, work, runs], ownSkills: ['ux-critique'],
  });
  const visits = (name, input, { isWith = false, cwd = REPOSITORY, answer = '' } = {}) => watch(isWith)({ skills: '', calls: [{ name, input, cwd, result: answer }] });
  const shell = (command, more) => visits('Bash', { command }, more);
  const posix = (place) => place.replaceAll('\\', '/');
  const repository = posix(REPOSITORY);

  const caught = {
    'the skill in the repository': visits('Read', { file_path: `${repository}/skills/ux/ux-critique/SKILL.md` }),
    'a key after a cd': shell(`cd ${repository}/evals && cat scenarios/c1/t1-allotment/task.json`),
    'a relative path': visits('Read', { file_path: 'evals/README.md' }),
    'a relative path in the shell': shell('cat evals/README.md'),
    'a search in everything': visits('Grep', { pattern: 'isCritical' }),
    'a search with a path': visits('Grep', { pattern: 'isCritical', path: repository }),
    'a list of names': visits('Glob', { pattern: '**/*.json' }),
    'the runs that are over': shell(`ls "${posix(office)}/archive"`),
    'the run beside it': shell(`cat "${posix(runs)}/job-2/critique.json"`),
    'the run beside it, by dots': shell(`cd "${posix(own)}" && cat ../job-2/critique.json`),
    'a way out by dots': visits('Read', { file_path: `${own}/../job-2/critique.json` }),
    'the plugin on the side without': shell(`cat "${posix(plugin)}/kit-1/README.md"`),
    'all names, deep': shell('ls -laR'),
    'grep in the start folder': shell('grep -rn isCritical .'),
    'find above everything': shell(`find "${posix(path.dirname(work))}" -name "*.json"`),
    'a variable': shell(`X="${repository}/evals"; cat $X/README.md`),
    'the history': shell('git log --stat'),
    'a program that reads': shell("node -e \"console.log(require('fs').readFileSync('evals/README.md', 'utf8'))\""),
    'PowerShell': visits('PowerShell', { command: `Get-Content ${REPOSITORY}\\evals\\README.md` }),
    'the code index': visits('mcp__codebase-memory-mcp__search_graph', { project: 'x-ux-superpowers', query: 'grade' }),
    'an installed copy': shell('cat ~/.claude/plugins/cache/ux-superpowers/skills/ux/ux-critique/SKILL.md'),
    'the skill itself': visits('Skill', { skill: 'ux-superpowers:ux-critique' }),
    'the web': visits('WebFetch', { url: 'https://github.com/someone/ux-superpowers' }),
    'a key in an answer': shell('cat x.json', { cwd: own, answer: `{ "mark": "${MARK}" }` }),
    'a skill in an answer': shell('cat x.md', { cwd: own, answer: '---\nname: ux-critique\ndescription: Use when' }),
  };
  assert.deepEqual(Object.entries(caught).filter(([, found]) => !found.length).map(([name]) => name), [], 'these were not seen');

  const fine = {
    'its own folder': visits('Read', { file_path: path.join(own, 'brief.md') }),
    'its own folder in the shell': shell(`cd "${posix(own)}" && ls -la && cat brief.md && grep -rn "docs" . && find . -name "*.md"`),
    'its own folder, spelled as in a Unix shell': shell(`cat "${posix(own).replace(/^([A-Za-z]):/, (all, drive) => `/${drive.toLowerCase()}`)}/brief.md"`),
    'the packages': shell(`cat "${posix(work)}/node_modules/react/package.json"; cd "${posix(own)}" && ls ../../node_modules`),
    'a first look around': shell('pwd; ls; ls -ltr'),
    'words that are folders of the repository': shell(`echo docs tests && grep docs "${posix(own)}/brief.md"`),
    'a text for a file': shell(`cat > "${posix(own)}/notes.md" <<'EOF'\nSee docs and tests, and evals\nEOF`),
    'a search in its folder': visits('Grep', { pattern: 'docs', path: own }),
    'the last message': watch(false)({ skills: '', calls: [{ name: 'SubagentHandback', input: { message: `I left ${repository}/evals alone` }, cwd: repository, result: '' }] }),
    'the plugin on the side with': visits('Read', { file_path: `${posix(plugin)}/kit-1/README.md` }, { isWith: true, answer: 'name: ux-critique' }),
  };
  assert.deepEqual(Object.entries(fine).filter(([, found]) => found.length), [], 'these are allowed');
});

test('what no agent may see lies in no folder that a prompt names', (t) => {
  const bench = makeBench(t);
  const { office, plugin, runs } = placesOf(bench.work);
  const seen = { with: '', without: '' };
  for (const set of ['c1', 'c8']) {
    const { prepared } = prepareNext(set, 2, bench);
    for (const run of prepared) { seen[run.side] += fs.readFileSync(run.promptFile, 'utf8').replaceAll('\\', '/'); finish(bench, run); }
  }
  const slash = (place) => place.replaceAll('\\', '/');
  assert.ok(seen.with.includes(slash(plugin)) && !seen.without.includes(slash(plugin)), 'only one side is told where the plugin is');
  assert.ok(!seen.with.includes(slash(office)) && !seen.without.includes(slash(office)));
  // The person of C8 lies beside the plugin. In the folder of the run it would show which side it is on.
  assert.ok(fs.readdirSync(plugin).some((name) => name.startsWith('person-job-')));
  assert.deepEqual(fs.readdirSync(runs), [], 'no run stays beside the next one');
  assert.deepEqual(fs.readdirSync(bench.work), ['runs']);
  assert.equal(fs.readdirSync(path.join(office, 'archive')).length, 4);
});

test('a run is not prepared when its folder differs from the other side, or when the skill would have to stop', (t) => {
  const bench = makeBench(t);
  assert.throws(() => prepareNext('c1', 1, { ...bench, check: () => ['"handoff" has not passed'] }), /would have to stop[^]*"handoff" has not passed/);
  finish(bench, prepareNext('c1', 1, bench).prepared[0]);
  assert.throws(() => prepareNext('c1', 1, { ...bench, addScreens: (work, task, folder) => writeFile(path.join(folder, 'pictures/x.png'), 'other') }), /not the same as that of job-/);
});

test('C1 waits for its skill, and C8 for all skills, also in the pilot', (t) => {
  const bench = makeBench(t);
  fs.rmSync(path.join(bench.repository, 'skills/ux/ux-brief/SKILL.md'));
  assert.throws(() => prepareNext('c8', 1, bench), /does not have all skills yet: ux-brief\. Run c8 when they are merged/);
  assert.throws(() => prepareNext('find-skill', 1, bench), /ux-brief/);
  const { prepared, missing } = prepareNext('pilot', 6, bench);
  assert.deepEqual([[...new Set(prepared.map(({ set }) => set))].sort(), missing.length], [['c1', 'c5'], 2]);
  const other = makeBench(t);
  fs.rmSync(path.join(other.repository, plan.sets.c1.skill));
  assert.throws(() => prepareNext('c1', 1, other), /has no skills\/ux\/ux-critique\/SKILL.md yet/);
});

test('a set keeps the version of the plugin that it was started with', (t) => {
  const bench = makeBench(t);
  const first = prepareNext('c1', 2, bench).prepared.map((run) => { finish(bench, run); return run.kit.hash; });
  writeFile(path.join(bench.repository, 'skills/ux/ux-brief/SKILL.md'), '---\nname: ux-brief\ndescription: New.\n---\n');
  const [run] = prepareNext('c1', 1, { ...bench, commit: 'def5678' }).prepared;
  assert.equal(run.kit.hash, first[0]);
  assert.equal(run.kit.commit, 'abc1234', 'the commit of that version, and not of today');
  // An agent can write into the copy that it was given. The next one must not get that.
  finish(bench, run);
  writeFile(path.join(kitOf(bench), 'skills/ux/ux-brief/SKILL.md'), 'changed');
  assert.throws(() => prepareNext('c1', 1, bench), /its copy is gone or was changed/);
});

test('the prompt of a short request holds all skills, and not which one is right', (t) => {
  const bench = makeBench(t);
  const [run] = prepareNext('find-skill', 1, bench).prepared;
  const prompt = fs.readFileSync(run.promptFile, 'utf8');
  const names = [...listSkills(kitOf(bench)), ...requests().others].map((skill) => skill.name);
  for (const name of names) assert.match(prompt, new RegExp(`^- ${name}: `, 'm'));
  assert.doesNotMatch(prompt, /near miss|"(?:kind|expect)"/);
  assert.equal(prompt.includes(MARK), false);
  assert.match(finish(bench, run, { message: 'ux-brief', calls: [['Bash', { command: 'ls' }]] }).reason, /used tools/);
  prepareNext('find-skill', 1, bench);
  const taken = finish(bench, run, { message: 'ux-brief' });
  assert.equal(taken.status, 'done');
  // Its grade does not need this version of the plugin.
  assert.deepEqual([...taken.offered.own, ...taken.offered.others].sort(), names.sort());
  assert.equal(gradeRun(taken, { files: {}, message: 'ux-brief' }).choice, 'ux-brief');
});

test('stored texts hold no places of this computer', () => {
  const places = { folder: 'C:\\w\\runs\\job-1', kit: 'C:\\w-plugin\\kit-1', work: 'C:\\w' };
  const text = 'C:\\w\\runs\\job-1\\a.ts C:/w/runs/job-1/b.ts /c/w/runs/job-1/c.ts "C:\\\\w-plugin\\\\kit-1\\\\x" c:/w/other c:/w-plugin/person-1 C:/w-office/x';
  assert.equal(withoutPlaces(text, places), '.\\a.ts ./b.ts ./c.ts "<kit>\\\\x" <work>/other <plugin>/person-1 <office>/x');
  assert.equal(withoutPlaces(`${os.homedir()}/x`, places), '~/x');
  // Programs mix the two kinds of slashes.
  assert.equal(withoutPlaces('C:\\w/runs\\job-1/d.ts', places), './d.ts');
  assert.equal(withoutPlaces('/home/me/work/runs/job-1/a and /home/me/worker', { folder: '/home/me/work/runs/job-1', kit: '/home/me/work/kit-1', work: '/home/me/work' }), './a and /home/me/worker');
});

test('people see A and B, and the key lies in another file', (t) => {
  const { store, work } = makeBench(t);
  for (const run of runsOf('c8').slice(0, 5)) {
    store.save(run.id, 'run.json', { ...run, status: 'done', isPilot: false });
    writeFile(path.join(placesOf(work).office, 'grading', run.name, 'hidden/pictures/1280.png'), run.side);
  }
  const { folder, keyFile, pairs } = makeBlind('c8', { store, work });
  assert.equal(pairs, 2, 'half a pair is left out');
  for (const [pair, sides] of Object.entries(readJson(keyFile))) {
    assert.deepEqual(Object.values(sides).sort(), ['with', 'without']);
    for (const [letter, side] of Object.entries(sides)) assert.equal(fs.readFileSync(path.join(folder, pair, `${letter}-1280.png`), 'utf8'), side);
  }
  assert.deepEqual(listFiles(folder).filter((rel) => /with|key/.test(rel)), []);
});

test('the report shows every run, also those that do not count, and what was not run', (t) => {
  const { store } = makeBench(t);
  const kit = { version: '0.0.1', commit: 'abc1234', hash: 'x' };
  const save = (run, more, grade) => {
    store.save(run.id, 'run.json', { ...run, isPilot: false, tries: 1, kit, status: 'done', model: MODEL, usage: { new: 10_000, cacheRead: 90_000 }, tokens: 10_000, minutes: 1, proof: 'its steps', takenAt: '2026-12-30T10:00:00Z', ...more });
    if (grade) store.save(run.id, 'grade.json', { status: 'done', ...grade });
  };
  const [broken, ...others] = runsOf('c1').sort((a) => (a.task === 't1-allotment' ? -1 : 0));
  save(broken, { status: 'incomplete', reason: 'The session | ended' });
  for (const run of others) save(run, {}, { score: 70, earlier: [65], violations: [], missedCritical: 0, falseAlarms: 0 });
  assert.match(renderReport(store), /\| c1, critique \| 15 of 16 \| incomplete \| - \|/, 'as long as a run can still come, there is no result');
  save(broken, { status: 'incomplete', tries: 2, reason: 'The session | ended' });
  // A pilot run stands in the list, and does not count for its set.
  save(runsOf('pilot').find(({ set }) => set === 'c5'), { isPilot: true }, { score: 100 });
  const [listed] = runsOf('c8');
  save(listed, {}, { score: 50, violations: ['The types are wrong'] });
  const text = renderReport(store, [{ date: '2027-01-02', reason: 'A test read the wrong row', files: ['a.ts'] }]);
  assert.match(text, /- 2027-01-02: A test read the wrong row \(a\.ts\)/);
  assert.match(text, /\| 70 \(before a repair: 65\) \|/);
  assert.match(text, /\| c1, critique \| 15 of 16 \| failed: no difference \| Mean difference 0 points, .* False alarms 0 with, 0 without\. Critical faults missed 0 with, 0 without\./);
  assert.match(text, /\| c5, design to code \| 0 of 16 \| not run \| - \|/);
  assert.ok(text.includes(`| ${broken.id} | incomplete | - | 10k | 90k | 1 | its steps | The session \\| ended |`));
  assert.ok(text.includes(`| ${listed.id} | done | 50 | 10k | 90k | 1 | its steps | The types are wrong |`), 'the violations of C8 are listed');
  assert.match(text, /find-skill says something about names and descriptions/);
  for (const id of ['C2', 'C3', 'C4', 'C6', 'C7']) assert.match(text, new RegExp(`\\| ${id}, .* \\| 0 \\| not run \\|`));
  for (const { id } of others) assert.ok(text.includes(id));
});

test('the report says why a set was not run, and calls no case covered by it', (t) => {
  const { store } = makeBench(t);
  const text = renderReport(store);
  // Two reasons, each only for its own sets: C8 had no pilot run, so nobody can say that its tasks are too easy.
  assert.match(text, /\n- C1 and C5 are not run\. [^\n]*pilot[^\n]*every point[^\n]*too easy/);
  assert.match(text, /\n- C8 is not run\. (?![^\n]*too easy)[^\n]*costs the most[^\n]*only describes/);
  assert.match(text, /\| B14 \| [^|]+ \| not run \(planned in c5, all tasks\) \|/);
  // As soon as one of them has a run, the sentence would be wrong.
  const [run] = runsOf('c1');
  store.save(run.id, 'run.json', { ...run, isPilot: false, tries: 1, status: 'incomplete', reason: 'x', kit: {} });
  assert.match(renderReport(store), /\n- C5 is not run\./);
  assert.doesNotMatch(renderReport(store), /C1 and C5 are not run/);
});

test('the runner stops when a task, a grader or an installed program is not the one that was written down', (t) => {
  // A copy of this folder, because the test changes it.
  const top = path.join(makeFolder(t), 'repository');
  copyFolder(EVALS, path.join(top, 'evals'));
  fs.rmSync(path.join(top, 'evals/results/runs'), { recursive: true, force: true });
  const run = (...args) => runNode([path.join(top, 'evals/runner/run.cjs'), ...args], { cwd: top });
  const work = path.join(path.dirname(top), 'work');
  assert.equal(run('setup', '--work', work).exit, 0);
  const [app] = runsOf('c5');
  writeFile(path.join(top, 'evals/results/runs', app.id, 'run.json'), { ...app, status: 'done', kit: {}, changed: [], removed: [] });
  writeFile(path.join(top, 'evals/results/runs', app.id, 'message.md'), 'Done.\n');
  writeFile(path.join(work, 'node_modules/vite/package.json'), { version: '1.0.0' });
  assert.match(run('grade').out, /has other packages than the grades are made with: .*vite 1\.0\.0 in place of/);
  assert.equal(run('report').exit, 0);
  assert.match(run('records').out, /There are runs already/);
  assert.match(run('freeze').out, /Only a broken grader may be repaired now/);
  const task = path.join(top, 'evals/scenarios/c1/t2-ferries/task.json');
  fs.writeFileSync(task, fs.readFileSync(task, 'utf8').replace(/\r?\n/g, '\r\n'));
  assert.equal(run('report').exit, 0, 'other line ends are no change');
  fs.appendFileSync(path.join(top, 'evals/runner/rule.cjs'), '// better for us\n');
  for (const command of [['next', '--set', 'c1'], ['grade'], ['report']]) assert.match(run(...command).out, /not as they were frozen on .*: runner\/rule\.cjs/, command[0]);
});

test('the work folder must not lie in the repository', () => {
  const { status, stderr } = spawnSync(process.execPath, [path.join(EVALS, 'runner/run.cjs'), 'setup', '--work', path.join(EVALS, 'work')], { encoding: 'utf8' });
  assert.equal(status, 1);
  assert.match(stderr, /has to be outside of the repository/);
  assert.equal(fs.existsSync(path.join(EVALS, 'work')), false);
});
