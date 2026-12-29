'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { EVALS, REPOSITORY, listFiles, readJson, writeFile } = require('./files.cjs');
const { makeBlind } = require('./blind.cjs');
const { loadTask } = require('./fixture.cjs');
const { gradeRun } = require('./grade.cjs');
const { SETS, plan, runsOf, tasksOf } = require('./plan.cjs');
const { renderReport, resultOf } = require('./report.cjs');
const { runApp } = require('./grade-app.cjs');
const { giveUp, prepareNext, takeRun } = require('./runs.cjs');
const { changedSinceFrozen, frozenFile, hashFrozen, openStore, readFrozen } = require('./store.cjs');

// The runner of the evaluation. It prepares runs, takes results in, grades them and goes on from what is stored. It never starts a model.

const HELP = `node evals/runner/run.cjs <command>

  setup --work <folder>            Makes a work folder outside of the repository, and prints what has to be installed in it
  next --set <set> --runs <n>      Prepares the next runs, at most ${plan.mostInOneGo}: a folder and a prompt for each. Sets: pilot, ${SETS.join(', ')}
  take <name> --message <file> --tokens <n> --minutes <n> [--transcript <file>]
                                   Takes the result of a run in. The transcript is the file with the steps of the agent:
                                   it shows the model, and whether the skill was read. Without it, give --model <id>
  take <name> --incomplete "<why>" For a run that broke off. It can be prepared once more
  grade [<name>] [--again]         Grades what is not graded yet, or one run, or all of it again
  status                           What is done, what is next, and the tokens so far
  report                           Writes evals/results/README.md by the rules
  blind --set <c5|c8>              Pictures of both sides as A and B for people, with the key in another file
  prove [<set>]                    Grades our own good and bad solutions, to see whether the graders still work here
  freeze [--correction "<why>"]    Writes down the hashes of tasks, graders and rules. After the first run only with a reason
`;
const stop = (message) => Object.assign(new Error(message), { isExpected: true });
const store = openStore();
const workFile = path.join(EVALS, 'results/tmp/work.json');

function getWork() {
  if (!fs.existsSync(workFile)) throw stop('There is no work folder yet: node evals/runner/run.cjs setup --work <folder outside of the repository>');
  return readJson(workFile).work;
}
const ask = (program, ...args) => spawnSync(program, args, { cwd: REPOSITORY, encoding: 'utf8', shell: process.platform === 'win32' && program !== 'git' }).stdout?.trim() || null;
const isInstalled = (work) => fs.existsSync(path.join(work, 'node_modules/@playwright/test/package.json'));

function setup({ work: given }) {
  if (!given) throw stop('Say where: setup --work <folder>');
  const work = path.resolve(given);
  const inside = path.relative(REPOSITORY, work);
  if (!inside.startsWith('..') && !path.isAbsolute(inside)) throw stop('The work folder has to be outside of the repository. Otherwise an agent finds the tasks and the hidden tests');
  fs.mkdirSync(work, { recursive: true });
  fs.copyFileSync(path.join(EVALS, 'runner/bench/package.json'), path.join(work, 'package.json'));
  writeFile(path.join(work, '.npmrc'), 'package-lock=false\n');
  writeFile(workFile, { work });
  return [`The work folder is ${work}`, ...(isInstalled(work) ? ['The packages are installed'] : ['Run these two commands there, once for all runs:', '  npm install --no-audit --no-fund', '  npx playwright install chromium'])];
}

function next({ set, runs }) {
  if (!set) throw stop(`Say which set: --set pilot, or one of ${SETS.join(', ')}`);
  const changed = changedSinceFrozen();
  if (changed.length) throw stop(`These files are not as they were frozen on ${readFrozen().date}: ${changed.slice(0, 8).join(', ')}. Nothing changes after the rules are written down. Put them back`);
  const work = getWork();
  if (set !== 'find-skill' && !isInstalled(work)) throw stop('The packages are missing. See: setup');
  const commit = ask('git', 'rev-parse', '--short', 'HEAD');
  const { prepared, missing } = prepareNext(set, Number(runs ?? 2), { work, store, commit, claudeCode: ask('claude', '--version') });
  if (!prepared.length) return [`Every run of ${set} has a result, or was tried twice`];
  return [
    ...missing.map((reason) => `Left out for now: ${reason}`),
    `${prepared.length} prepared. Start a new agent for each, in this order, with the model "${plan.model.ask}", and give it exactly the text of the file and nothing else:`,
    ...prepared.flatMap(({ name, promptFile }, i) => [`${i + 1}. ${name}: ${promptFile}`, `   then: node evals/runner/run.cjs take ${name} --message <file with its last message> --tokens <n> --minutes <n> --transcript <file with its steps>`]),
    'Then: node evals/runner/run.cjs grade',
  ];
}

function take([name], { message, tokens, minutes, model, transcript, incomplete }) {
  if (!name) throw stop('Say which run: take <name>');
  if (incomplete) return [`${giveUp(store, name, incomplete).id} is incomplete: ${incomplete}`];
  if (!message) throw stop('Give the file with the last message of the agent: --message <file>');
  const taken = takeRun(name, {
    message: fs.readFileSync(message, 'utf8'), tokens: Number(tokens), minutes: Number(minutes), model, transcript: transcript && fs.readFileSync(transcript, 'utf8'),
  }, { work: getWork(), store });
  return [taken.status === 'done' ? `${taken.name} is in. ${(taken.changed ?? []).length} files are stored` : `${taken.name} does not count: ${taken.reason}`];
}

function grade([name], { again }) {
  const work = getWork();
  const open = store.all().filter((run) => run.status === 'done' && (name ? [run.name, run.id].includes(name) : again || store.grade(run.id)?.status !== 'done'));
  return open.map((run) => {
    const kit = path.join(work, `kit-${run.kit.hash.slice(0, 8)}`);
    const found = gradeRun({ set: run.set, task: run.task, changed: run.changed, removed: run.removed }, { files: store.files(run.id), message: store.message(run.id), bench: work, folder: path.join(work, 'grading', run.name), kit });
    const old = store.grade(run.id);
    // After a repair of a grader, the old number stays visible.
    const earlier = [...(old?.earlier ?? []), ...(old?.score !== undefined && old.score !== found.score ? [old.score] : [])];
    store.save(run.id, 'grade.json', { ...found, ...(earlier.length ? { earlier } : {}) });
    return `${run.name}: ${found.status === 'done' ? 'graded' : `could not be graded: ${found.reason}`}`;
  });
}

function status() {
  const records = store.all();
  const tokens = records.reduce((sum, run) => sum + (run.tokens ?? 0), 0);
  return [
    ...['pilot', ...SETS].map((set) => {
      const runs = runsOf(set).map(({ id }) => store.run(id));
      const count = (state) => runs.filter((run) => run?.status === state).length;
      return `${set}: ${count('done')} of ${runs.length} done, ${count('prepared')} prepared, ${count('incomplete')} incomplete`;
    }),
    `Tokens so far: ${tokens}`,
    ...records.filter((run) => run.status === 'prepared').map(({ name }) => `Waits for its result: ${name}`),
    ...records.filter((run) => run.status === 'done' && !store.grade(run.id)).map(({ name }) => `Waits for "grade": ${name}`),
  ];
}

function report() {
  writeFile(path.join(store.folder, 'README.md'), renderReport(store, readFrozen().corrections));
  return ['evals/results/README.md is written', ...SETS.map((set) => `${set}: ${resultOf(store, set).verdict}`)];
}

function blind({ set }) {
  if (!['c5', 'c8'].includes(set)) throw stop('Only c5 and c8 have pictures: blind --set c5');
  const { folder, keyFile, pairs } = makeBlind(set, { store, work: getWork() });
  return [`${pairs} pairs are in ${folder}. Open ${keyFile} only when all choices are written down`];
}

/** Prints each line at once, because all of it takes many minutes. */
function prove([only]) {
  const work = getWork();
  for (const set of only ? [only] : ['c5', 'c8']) {
    const top = path.join(EVALS, 'scenarios', set, 'reference');
    const files = Object.fromEntries(listFiles(top).map((rel) => [rel, fs.readFileSync(path.join(top, rel), 'utf8')]));
    for (const name of tasksOf(set)) {
      const task = loadTask(set, name);
      for (const [kind, given] of Object.entries({ good: files, bad: {} })) {
        const { status: state, types, unit, hidden } = runApp(path.join(work, 'grading', `prove-${name}`), set, task, { files: given }, { bench: work });
        console.log(`${set} ${name}, ${kind}: ${state}, ${hidden.passed.length} of ${Object.keys(task.hidden).length} criteria, types ${types.isPassed ? 'right' : 'wrong'}, unit tests ${unit.isPassed ? 'pass' : 'fail'}`);
        if (kind === 'good' && hidden.problems.length) console.log(hidden.problems.map((problem) => `  ${problem}`).join('\n'));
      }
    }
  }
  return ['A good solution has to meet all criteria, and the untouched app only few of them'];
}

function freeze({ correction }) {
  const files = hashFrozen();
  const old = fs.existsSync(frozenFile) ? readFrozen() : { corrections: [] };
  const hasRuns = store.all().length > 0;
  if (hasRuns && !correction) throw stop('There are runs already. Only a broken grader may be repaired now: freeze --correction "<what was broken>", and then grade --again');
  const date = new Date().toISOString().slice(0, 10);
  const changed = Object.keys(files).filter((rel) => old.files?.[rel] !== files[rel]);
  const corrections = hasRuns ? [...old.corrections, { date, reason: correction, files: changed }] : old.corrections;
  writeFile(frozenFile, { date: hasRuns ? old.date : date, corrections, files });
  return [`${Object.keys(files).length} files are frozen`];
}

const COMMANDS = {
  setup: (rest, options) => setup(options), next: (rest, options) => next(options), take, grade, status, report, blind: (rest, options) => blind(options), prove, freeze: (rest, options) => freeze(options),
};
const text = { type: 'string' };
const OPTIONS = { work: text, set: text, runs: text, message: text, tokens: text, minutes: text, model: text, transcript: text, incomplete: text, correction: text, again: { type: 'boolean' } };

function main(args) {
  const { values, positionals: [command, ...rest] } = parseArgs({ args, options: OPTIONS, allowPositionals: true });
  if (!Object.hasOwn(COMMANDS, command ?? '')) return [HELP];
  return COMMANDS[command](rest, values);
}

try {
  console.log(main(process.argv.slice(2)).join('\n'));
} catch (error) {
  if (!error.isExpected && !error.code?.startsWith?.('ERR_PARSE_ARGS')) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
