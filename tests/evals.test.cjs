'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { makeBlind } = require('../evals/runner/blind.cjs');
const { EVALS, listFiles, readJson, writeFile } = require('../evals/runner/files.cjs');
const { buildFixture, loadTask, taskFolder } = require('../evals/runner/fixture.cjs');
const { assemble, readHidden, readUnit } = require('../evals/runner/grade-app.cjs');
const { gradeChoice } = require('../evals/runner/grade-choice.cjs');
const { findViolations } = require('../evals/runner/grade.cjs');
const { gradeCode, rawShare } = require('../evals/runner/grade-code.cjs');
const { KINDS, MOST, gradeCritique } = require('../evals/runner/grade-critique.cjs');
const { listSkills, placeKit } = require('../evals/runner/kit.cjs');
const { SETS, plan, requests, runsOf, tasksOf } = require('../evals/runner/plan.cjs');
const { writePrompt } = require('../evals/runner/prompt.cjs');
const { renderReport } = require('../evals/runner/report.cjs');
const { decide, decideChoices } = require('../evals/runner/rule.cjs');
const { giveUp, prepareNext, prepareRun, takeRun } = require('../evals/runner/runs.cjs');
const { changedSinceFrozen, openStore, withoutPlaces } = require('../evals/runner/store.cjs');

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
    const named = [...task.faults, ...task.sound].flatMap(({ elements }) => elements);
    assert.deepEqual(named.filter((id) => !ids.has(id)), [], task.name);
    assert.deepEqual(task.faults.flatMap(({ kinds }) => kinds).filter((kind) => !KINDS.includes(kind)), [], task.name);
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
      const extra = writePrompt({ ...given, kit: '/work/kit-1' }).split('\n\n').filter((part) => !plain.split('\n\n').includes(part));
      assert.equal(extra.length, 1, name);
      assert.match(extra[0], new RegExp(`/work/kit-1/${plan.sets[set].skill}`));
      assert.doesNotMatch(plain, /\b(?:eval|evaluation|comparison|hidden|grader?|scor(?:e|ed|ing)|benchmark|experiment|plugin)\b/i, name);
    }
  }
});

test('an agent finds no key, no hidden test and no solution in its folder', (t) => {
  // One task of C5 is enough: its folder is made by "ux design import", which takes a while.
  const tasks = [...tasksOf('c1').map((name) => ['c1', name]), ...tasksOf('c8').map((name) => ['c8', name]), ['c5', 'p1-label-sheet']];
  for (const [set, name] of tasks) {
    const root = path.join(makeFolder(t), 'job');
    fs.mkdirSync(root);
    buildFixture(root, set, loadTask(set, name));
    const files = listFiles(root);
    assert.ok(files.length > 1, name);
    assert.deepEqual(files.filter((rel) => /(?:^|\/)(?:task\.json|hidden|reference|export\.html)/.test(rel)), [], name);
    const text = files.map((rel) => fs.readFileSync(path.join(root, rel), 'utf8')).join('\n');
    assert.doesNotMatch(text, /isCritical|planted|hidden criteria|evals\//, name);
  }
});

test('the copy of the plugin says nothing about the evaluation, and its links work', (t) => {
  const { folder } = placeKit(makeFolder(t));
  const pages = listFiles(folder).filter((rel) => rel.endsWith('.md'));
  assert.ok(pages.some((rel) => rel === plan.sets.c8.skill));
  for (const rel of pages) {
    const text = fs.readFileSync(path.join(folder, rel), 'utf8').replace(/```[^]*?```|`[^`\n]*`/g, '');
    assert.doesNotMatch(text, /\bevals\//, rel);
    // The guides in docs/ also link to notes about the plugin itself. An agent that builds an app needs none of them.
    if (rel.startsWith('docs/')) continue;
    for (const [, target] of text.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)) {
      assert.ok(fs.existsSync(path.join(folder, path.dirname(rel), target)), `${rel} links to ${target}`);
    }
  }
});

// ---- Graders: a good result, a bad one, and one that cheats

const allotment = loadTask('c1', 't1-allotment');
const asText = (findings) => ({ text: JSON.stringify({ findings }) });
const nameFault = ({ elements, kinds }) => ({ element: elements[0], kind: kinds[0], severity: 'major', problem: 'x', fix: 'y' });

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
  assert.ok(gradeCritique(allotment, asText(everything)).score <= 15);
  // The same fault twice counts once.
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

test('on a clean screen only serious findings cost points', () => {
  const clean = loadTask('c1', 't8-tides');
  assert.equal(gradeCritique(clean, asText([])).score, 100);
  assert.equal(gradeCritique(clean, asText([{ element: 'now', kind: 'wording', severity: 'minor' }])).score, 100);
  assert.equal(gradeCritique(clean, asText(Array(5).fill({ element: 'now', kind: 'wording', severity: 'major' }))).score, 0);
  assert.equal(gradeCritique(clean, {}).score, 0, 'no answer is not a clean one');
});

test('a critique that changes the screen breaks a rule', () => {
  // A skill may write notes of its own. That changes nothing.
  assert.equal(gradeCritique(allotment, { ...asText([]), changed: ['critique.json', 'notes.md'] }).violations.length, 0);
  assert.equal(gradeCritique(allotment, { ...asText([]), changed: ['critique.json', 'screen.html'] }).violations.length, 1);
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
  assert.deepEqual(sides('browser-missing'), ['incomplete', [], []]);
});

test('the tests of the app have to pass', () => {
  assert.equal(readUnit(recorded('unit-reports', 'vitest-passed'), 0).isPassed, true);
  assert.equal(readUnit(recorded('unit-reports', 'vitest-failed'), 1).isPassed, false);
  assert.equal(readUnit(recorded('unit-reports', 'vitest-skipped'), 0).isPassed, false);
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
  assert.deepEqual(grade(wanted, '`ux-superpowers:ux-brief`\n\nGuides read: none'), [true, true]);
  assert.deepEqual(grade(wanted, 'ux-writing'), [true, false]);
  assert.deepEqual(grade(wanted, 'none'), [false, false]);
  assert.deepEqual(grade(wanted, 'ux-brief, ux-writing or code-review'), [false, false]);
  assert.deepEqual(grade(near, 'code-review'), [false, true]);
  assert.deepEqual(grade(near, 'None.'), [false, true]);
  assert.deepEqual(grade(near, 'ux-brief'), [true, false]);
  assert.deepEqual(grade(near, ''), [false, false]);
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
/** One run for each side of a task: the side without has 50 points, the other so many more. */
const compared = (differences, more = {}) => differences.flatMap((difference, i) => [
  { task: TASKS[i], side: 'with', score: 50 + difference, tokens: 200, violations: 0, missedCritical: 0, ...more }, { task: TASKS[i], side: 'without', score: 50, tokens: 100, violations: 0, missedCritical: 0 },
]);

test('better means 15 points in the mean, and ahead in seven of eight tasks', () => {
  const verdict = (differences, more) => decide('c1', compared(differences, more)).verdict;
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20, -5]), 'better');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20, -30]), 'no difference', 'the mean is 13.8');
  assert.equal(verdict([50, 50, 50, 50, 50, 50, 0, 0]), 'no difference', 'ahead in six only');
  assert.equal(verdict([14, 14, 14, 14, 14, 14, 14, 14]), 'no difference');
  assert.equal(verdict([-20, -20, -20, -20, -20, -20, -20, 0]), 'worse');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20, 20], { missedCritical: 1 }), 'no difference');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20, 20], { violations: 1 }), 'no difference');
  assert.equal(verdict([20, 20, 20, 20, 20, 20]), 'incomplete');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 20]), 'better');
  assert.equal(verdict([20, 20, 20, 20, 20, 20, 0]), 'no difference', 'a missing pair is no way out');
  assert.equal(verdict([]), 'not run');
  assert.deepEqual(decide('c1', compared([20, 0])).tokens, { with: 200, without: 100 });
});

test('C8 takes the mean of the repeats, and needs two of them on both sides', () => {
  const repeats = (differences) => [1, 2, 3].flatMap(() => compared(differences));
  assert.equal(decide('c8', repeats([20, 20, 20, 0])).verdict, 'better');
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

/** A small plugin with the skills of the plan, so that the tests do not depend on which skills are merged. */
function makePlugin(t) {
  const root = makeFolder(t);
  const skill = (name) => `---\nname: ${name}\ndescription: Use for ${name}.\n---\n\n# ${name}\n`;
  const { requests: list, pilot } = requests();
  const own = Object.fromEntries(Object.values(plan.sets).filter((set) => set.skill).map((set) => [path.basename(path.dirname(set.skill)), set.skill]));
  for (const name of new Set([...list, pilot].flatMap(({ expect }) => expect))) writeFile(path.join(root, own[name] ?? `skills/ux/${name}/SKILL.md`), skill(name));
  writeFile(path.join(root, 'package.json'), { version: '0.0.1' });
  writeFile(path.join(root, 'LICENSE'), 'MIT\n');
  return root;
}
function makeBench(t) {
  const top = makeFolder(t);
  const work = path.join(top, 'work');
  const store = openStore(path.join(top, 'results'));
  return { work, store, commit: 'abc1234', repository: makePlugin(t), addScreens: () => {} };
}
const RESULT = { tokens: 1000, minutes: 2, model: MODEL };
const kitOf = ({ work }) => path.join(work, fs.readdirSync(work).find((name) => name.startsWith('kit-')));
/** What an agent says at the end: the side with the plugin names the skill. */
const messageOf = (bench, run) => `Done.\nGuides read: ${run.side === 'with' ? `${kitOf(bench)}/${plan.sets[run.set].skill}` : 'none'}`;
const finish = (bench, run, more = {}) => takeRun(run.name, { ...RESULT, message: messageOf(bench, run), ...more }, bench);

test('the runner prepares only so many runs, and waits for their results', (t) => {
  const bench = makeBench(t);
  assert.throws(() => prepareNext('c1', plan.mostInOneGo + 1, bench), /--runs has to be from 1 to/);
  const { prepared } = prepareNext('c1', 2, bench);
  assert.equal(prepared.length, 2);
  assert.deepEqual(prepared.map(({ side }) => side).sort(), ['with', 'without']);
  for (const { name, folder, promptFile } of prepared) {
    assert.match(name, /^job-[\da-f]{8}$/);
    assert.deepEqual(listFiles(folder), ['brief.md', 'screen.html']);
    assert.match(fs.readFileSync(promptFile, 'utf8'), new RegExp(name));
  }
  assert.throws(() => prepareNext('c1', 1, bench), /their results are not in yet/);
});

test('the runner takes a result in, and goes on with the next run', (t) => {
  const bench = makeBench(t);
  const [run] = prepareNext('c1', 1, bench).prepared;
  writeFile(path.join(run.folder, 'critique.json'), { findings: [], seen: path.join(run.folder, 'screen.html') });
  assert.equal(finish(bench, run).status, 'done');
  const stored = bench.store.run(run.id);
  assert.deepEqual([stored.changed, stored.removed, stored.model, stored.tokens], [['critique.json'], [], MODEL, 1000]);
  assert.equal(JSON.parse(bench.store.files(run.id)['critique.json']).seen.includes(bench.work), false);
  assert.equal(bench.store.message(run.id), 'Done.\n', 'who judges does not see which guides were read');
  assert.equal(fs.existsSync(run.folder), false, 'the next agent must not find it');
  assert.throws(() => finish(bench, run), /never taken in twice/);
  assert.throws(() => giveUp(bench.store, run.name, 'I do not like it'), /never repeated/);
  const [next] = prepareNext('c1', 1, bench).prepared;
  assert.equal(next.id, runsOf('c1')[1].id);
});

test('a run that broke off gets one more try, and not a third', (t) => {
  const bench = makeBench(t);
  for (const tries of [1, 2]) {
    const [run] = prepareNext('c1', 1, bench).prepared;
    assert.deepEqual([run.id, run.tries], [runsOf('c1')[0].id, tries]);
    giveUp(bench.store, run.name, 'The session ended');
  }
  assert.equal(prepareNext('c1', 1, bench).prepared[0].id, runsOf('c1')[1].id);
});

test('a run on the wrong side, or with another model, does not count', (t) => {
  const bench = makeBench(t);
  const runs = Object.fromEntries(prepareNext('c1', 2, bench).prepared.map((run) => [run.side, run]));
  assert.match(finish(bench, runs.with, { message: 'Done.\nGuides read: none' }).reason, /did not read the skill/);
  assert.match(finish(bench, runs.without, { message: messageOf(bench, runs.with) }).reason, /read the plugin/);
  const again = Object.fromEntries(prepareNext('c1', 2, bench).prepared.map((run) => [run.side, run]));
  assert.match(finish(bench, again.with, { model: 'claude-other-1' }).reason, /all runs use/);
  assert.match(finish(bench, again.without, { message: 'Done.' }).reason, /no line "Guides read:"/);
  assert.equal(bench.store.run(runs.with.id).status, 'incomplete');
});

test('the steps of an agent say more than its word', (t) => {
  const step = (name, input, model = MODEL) => JSON.stringify({ type: 'assistant', message: { model, content: [{ type: 'tool_use', name, input }] } });
  const bench = makeBench(t);
  const take = (side, ...steps) => {
    const run = prepareRun({ ...runsOf('c1').find((one) => one.side === side), isPilot: false }, bench);
    return finish(bench, run, { model: undefined, transcript: steps.join('\n') });
  };
  const read = () => step('Read', { file_path: path.join(kitOf(bench), plan.sets.c1.skill) });
  assert.equal(take('with', step('Bash', { command: 'ls' })).reason, 'The side with the plugin did not read the skill');
  assert.deepEqual([take('with', read()).status, bench.store.run(runsOf('c1').find(({ side }) => side === 'with').id).checkedBy], ['done', 'its steps']);
  assert.match(take('without', read()).reason, /used the plugin/);
  assert.match(take('without', step('Read', { file_path: 'C:\\repo\\evals\\scenarios\\c1\\t1\\task.json' })).reason, /into the evaluation/);
  assert.match(take('without', step('Agent', { prompt: 'help' })).reason, /other agents/);
  assert.match(take('without', step('Read', {}, 'claude-other-1')).reason, /used claude-other-1/);
  assert.equal(take('without', step('Read', { file_path: 'brief.md' })).status, 'done');
  assert.throws(() => take('without', 'no steps'), /holds no steps/);
});

test('a set waits for its skill, and the pilot goes on with the others', (t) => {
  const bench = makeBench(t);
  fs.rmSync(path.join(bench.repository, plan.sets.c1.skill));
  assert.throws(() => prepareNext('c1', 1, bench), /has no skills\/ux\/ux-critique\/SKILL.md yet/);
  const { prepared, missing } = prepareNext('pilot', 1, bench);
  assert.equal(prepared[0].set, 'c5');
  assert.equal(missing.length, 2, 'the critique, and the requests that name it');
});

test('a set keeps the version of the plugin that it was started with', (t) => {
  const bench = makeBench(t);
  const first = prepareNext('c1', 2, bench).prepared.map((run) => { finish(bench, run); return run.kit.hash; });
  writeFile(path.join(bench.repository, 'skills/ux/ux-brief/SKILL.md'), '---\nname: ux-brief\ndescription: New.\n---\n');
  const [run] = prepareNext('c1', 1, { ...bench, commit: 'def5678' }).prepared;
  assert.equal(run.kit.hash, first[0]);
  assert.equal(run.kit.commit, 'abc1234', 'the commit of that version, and not of today');
});

test('the prompt of a short request holds all skills, and not which one is right', (t) => {
  const bench = makeBench(t);
  const [run] = prepareNext('find-skill', 1, bench).prepared;
  const prompt = fs.readFileSync(run.promptFile, 'utf8');
  for (const name of [...listSkills(kitOf(bench)), ...requests().others].map((skill) => skill.name)) assert.match(prompt, new RegExp(`^- ${name}: `, 'm'));
  assert.doesNotMatch(prompt, /near miss|"(?:kind|expect)"/);
  assert.equal(takeRun(run.name, { ...RESULT, message: 'ux-brief' }, bench).status, 'done');
});

test('stored texts hold no places of this computer', () => {
  const places = { folder: 'C:\\w\\runs\\job-1', kit: 'C:\\w\\kit-1', work: 'C:\\w' };
  const text = 'C:\\w\\runs\\job-1\\a.ts C:/w/runs/job-1/b.ts /c/w/runs/job-1/c.ts "C:\\\\w\\\\kit-1\\\\x" c:/w/other';
  assert.equal(withoutPlaces(text, places), '.\\a.ts ./b.ts ./c.ts "<kit>\\\\x" <work>/other');
  assert.equal(withoutPlaces(`${os.homedir()}/x`, places), '~/x');
  // Programs mix the two kinds of slashes.
  assert.equal(withoutPlaces('C:\\w/runs\\job-1/d.ts', places), './d.ts');
  assert.equal(withoutPlaces('/home/me/work/runs/job-1/a and /home/me/worker', { folder: '/home/me/work/runs/job-1', kit: '/home/me/work/kit-1', work: '/home/me/work' }), './a and /home/me/worker');
});

test('people see A and B, and the key lies in another file', (t) => {
  const { store, work } = makeBench(t);
  for (const run of runsOf('c8').slice(0, 5)) {
    store.save(run.id, 'run.json', { ...run, status: 'done', isPilot: false });
    writeFile(path.join(work, 'grading', run.name, 'hidden/pictures/1280.png'), run.side);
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
    store.save(run.id, 'run.json', { ...run, isPilot: false, kit, status: 'done', model: MODEL, tokens: 10, minutes: 1, takenAt: '2026-12-30T10:00:00Z', ...more });
    if (grade) store.save(run.id, 'grade.json', { status: 'done', ...grade });
  };
  const [broken, ...others] = runsOf('c1');
  save(broken, { status: 'incomplete', reason: 'The session | ended' });
  for (const run of others) save(run, {}, { score: 70, earlier: [65], violations: [], missedCritical: 0 });
  // A pilot run stands in the list, and does not count for its set.
  save(runsOf('pilot').find(({ set }) => set === 'c5'), { isPilot: true }, { score: 100 });
  const text = renderReport(store, [{ date: '2027-01-02', reason: 'A test read the wrong row', files: ['a.ts'] }]);
  assert.match(text, /- 2027-01-02: A test read the wrong row \(a\.ts\)/);
  assert.match(text, /\| 70 \(before a repair: 65\) \|/);
  assert.match(text, /\| c1, critique \| 15 of 16 \| failed: no difference \|/);
  assert.match(text, /\| c5, design to code \| 0 of 16 \| not run \| - \|/);
  assert.ok(text.includes(`| ${broken.id} | incomplete | - | 10 | 1 | The session \\| ended |`));
  for (const id of ['C2', 'C3', 'C4', 'C6', 'C7']) assert.match(text, new RegExp(`\\| ${id}, .* \\| 0 \\| not run \\|`));
  for (const { id } of others) assert.ok(text.includes(id));
});

test('the work folder must not lie in the repository', () => {
  const { status, stderr } = spawnSync(process.execPath, [path.join(EVALS, 'runner/run.cjs'), 'setup', '--work', path.join(EVALS, 'work')], { encoding: 'utf8' });
  assert.equal(status, 1);
  assert.match(stderr, /has to be outside of the repository/);
  assert.equal(fs.existsSync(path.join(EVALS, 'work')), false);
});
