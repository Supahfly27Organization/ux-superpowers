'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { EVALS, REPOSITORY, listFiles, placeIn, readJson, stop, writeFile } = require('./files.cjs');
const { makeBlind } = require('./blind.cjs');
const { buildFixture, loadTask } = require('./fixture.cjs');
const { gradeRun, nextGrade } = require('./grade.cjs');
const { linkPackages, placesOf } = require('./places.cjs');
const { SETS, plan, runsOf, tasksOf } = require('./plan.cjs');
const { makeRecords } = require('./records.cjs');
const { renderReport, resultOf } = require('./report.cjs');
const { runApp } = require('./grade-app.cjs');
const { checkWithPlugin, giveUp, prepareNext, takeRun } = require('./runs.cjs');
const { changedSinceFrozen, frozenFile, hashFrozen, openStore, readFrozen } = require('./store.cjs');

// The runner of the evaluation. It prepares runs, takes results in, grades them and goes on from what is stored. It never starts a model.

const HELP = `node evals/runner/run.cjs <command>

  setup --work <folder>            Makes a work folder outside of the repository, and prints what has to be installed in it.
                                   Two more folders come beside it: <folder>-plugin and <folder>-office
  next --set <set> --runs <n>      Prepares the next runs, at most ${plan.mostInOneGo}: a folder and a prompt for each. Sets: pilot, ${SETS.join(', ')}
  take <name> --transcript <file>  Takes the result of a run in. The file holds the steps of its agent. The message, the tokens, the time and
                                   the model come from it, and it shows where the agent looked
  take <name> --incomplete "<why>" --transcript <file>
                                   For an agent that broke off. The run can be prepared once more. If no agent was ever started for
                                   it: --never-started in place of the file
  grade [<name>] [--again]         Grades what is not graded yet, or one run, or all of it again
  status                           What is done, what is next, and the tokens so far
  report                           Writes evals/results/README.md by the rules
  blind --set <c5|c8>              Pictures of both sides as A and B for people, with the key in another file
  prove [<set>]                    Checks the folders of all tasks with the plugin, and grades our own good and bad solutions
  records [--plugin <folder>]      Makes the records of the plugin in the folders of the tasks anew. Only before the first run
  freeze [--correction "<why>"]    Writes down the hashes of tasks, graders and rules. After the first run only with a reason
`;
const store = openStore();
const workFile = path.join(EVALS, 'results/tmp/work.json');

function getWork() {
  if (!fs.existsSync(workFile)) throw stop('There is no work folder yet: node evals/runner/run.cjs setup --work <folder outside of the repository>');
  return readJson(workFile).work;
}
const ask = (program, ...args) => spawnSync(program, args, { cwd: REPOSITORY, encoding: 'utf8', shell: process.platform === 'win32' && program !== 'git' }).stdout?.trim() || null;
const isInstalled = (work) => fs.existsSync(path.join(work, 'node_modules/@playwright/test/package.json'));

/** Stops when a task, a grader or a rule is not as it was written down. */
function assertFrozen() {
  const changed = changedSinceFrozen();
  if (changed.length) throw stop(`These files are not as they were frozen on ${readFrozen().date}: ${changed.slice(0, 8).join(', ')}. Nothing changes after the rules are written down. Put them back`);
}

/** The versions of the programs that grade. Stops when others are installed than those of runner/bench/package.json. */
function readTools(work) {
  const { dependencies, devDependencies } = readJson(path.join(EVALS, 'runner/bench/package.json'));
  const wanted = { ...dependencies, ...devDependencies };
  const versionOf = (name) => { const file = path.join(work, 'node_modules', name, 'package.json'); return fs.existsSync(file) ? readJson(file).version : 'none'; };
  const others = Object.entries(wanted).filter(([name, version]) => versionOf(name) !== version).map(([name, version]) => `${name} ${versionOf(name)} in place of ${version}`);
  if (others.length) throw stop(`The work folder has other packages than the grades are made with: ${others.join(', ')}. Run "setup" and its commands again`);
  return { node: process.version, ...wanted };
}

function setup({ work: given }) {
  if (!given) throw stop('Say where: setup --work <folder>');
  const work = path.resolve(given);
  const inside = path.relative(REPOSITORY, work);
  if (!inside.startsWith('..') && !path.isAbsolute(inside)) throw stop('The work folder has to be outside of the repository. Otherwise an agent finds the tasks and the hidden tests');
  fs.mkdirSync(work, { recursive: true });
  fs.copyFileSync(path.join(EVALS, 'runner/bench/package.json'), path.join(work, 'package.json'));
  writeFile(path.join(work, '.npmrc'), 'package-lock=false\n');
  writeFile(workFile, { work });
  return [`The work folder is ${work}. Never name ${placesOf(work).office} to an agent`, ...(isInstalled(work) ? ['The packages are installed'] : ['Run these two commands there, once for all runs:', '  npm install --no-audit --no-fund', '  npx playwright install chromium', 'All runs, and "grade", need the same PLAYWRIGHT_BROWSERS_PATH, if you use one'])];
}

function next({ set, runs }) {
  if (!set) throw stop(`Say which set: --set pilot, or one of ${SETS.join(', ')}`);
  assertFrozen();
  const work = getWork();
  if (set !== 'find-skill' && !isInstalled(work)) throw stop('The packages are missing. See: setup');
  const commit = ask('git', 'rev-parse', '--short', 'HEAD');
  const { prepared, missing } = prepareNext(set, Number(runs ?? 2), { work, store, commit, claudeCode: ask('claude', '--version') });
  if (!prepared.length) return [`Every run of ${set} has a result, or was tried twice`];
  return [
    ...missing.map((reason) => `Left out for now: ${reason}`),
    `${prepared.length} prepared. Start a new agent for each, in this order, with the model "${plan.model.ask}", and give it exactly the text of the file and nothing else:`,
    ...prepared.flatMap(({ name, promptFile }, i) => [`${i + 1}. ${name}: ${promptFile}`, `   then: node evals/runner/run.cjs take ${name} --transcript <file with its steps>`]),
    'Then: node evals/runner/run.cjs grade, and commit evals/results',
  ];
}

function take([name], { transcript, incomplete, 'never-started': neverStarted }) {
  if (!name) throw stop('Say which run: take <name>');
  const steps = transcript && fs.readFileSync(transcript, 'utf8');
  if (incomplete !== undefined) return [`${giveUp(name, { reason: incomplete, transcript: steps, neverStarted }, { work: getWork(), store }).id} is incomplete: ${incomplete}`];
  const taken = takeRun(name, { transcript: steps }, { work: getWork(), store });
  return [taken.status === 'done' ? `${taken.name} is in. ${(taken.changed ?? []).length} files are stored` : `${taken.name} does not count: ${taken.reason}`];
}

function grade([name], { again }) {
  assertFrozen();
  const work = getWork();
  const open = store.all().filter((run) => run.status === 'done' && (name ? [run.name, run.id].includes(name) : again || store.grade(run.id)?.status !== 'done'));
  const isForApps = open.some(({ set }) => ['c5', 'c8'].includes(set));
  const tools = isForApps ? readTools(work) : null;
  if (isForApps) linkPackages(work);
  const gradeOne = (run) => {
    const { side, ...plain } = run;
    const folder = placeIn(path.join(placesOf(work).office, 'grading'), run.name);
    const found = gradeRun(plain, { files: store.files(run.id), message: store.message(run.id), bench: work, folder });
    const next = nextGrade(store.grade(run.id), found, ['c5', 'c8'].includes(run.set) ? tools : null);
    if (next) store.save(run.id, 'grade.json', next);
    return found.status === 'done' ? 'graded' : `could not be graded${next ? '' : ', so its old grade stays'}: ${found.reason}`;
  };
  return open.map((run) => {
    try {
      return `${run.name}: ${gradeOne(run)}`;
    } catch (error) {
      // One stored run that is wrong does not stop the others.
      if (!error.isExpected) throw error;
      return `${run.name}: could not be graded: ${error.message}`;
    }
  });
}

function status() {
  const records = store.all();
  const tokens = records.flatMap((run) => [run, ...(run.attempts ?? [])]).reduce((sum, run) => sum + (run.tokens ?? 0), 0);
  return [
    ...['pilot', ...SETS].map((set) => {
      const runs = runsOf(set).map(({ id }) => store.run(id));
      const count = (state) => runs.filter((run) => run?.status === state).length;
      return `${set}: ${count('done')} of ${runs.length} done, ${count('prepared')} prepared, ${count('incomplete')} incomplete`;
    }),
    `New tokens so far, with every try: ${tokens}`,
    ...records.filter((run) => run.status === 'prepared').map(({ name }) => `Waits for its result: ${name}`),
    ...records.filter((run) => run.status === 'done' && !store.grade(run.id)).map(({ name }) => `Waits for "grade": ${name}`),
  ];
}

function report() {
  assertFrozen();
  writeFile(path.join(store.folder, 'README.md'), renderReport(store, readFrozen().corrections));
  return ['evals/results/README.md is written', ...SETS.map((set) => `${set}: ${resultOf(store, set).verdict}`)];
}

function blind({ set }) {
  if (!['c5', 'c8'].includes(set)) throw stop('Only c5 and c8 have pictures: blind --set c5');
  const { folder, keyFile, pairs } = makeBlind(set, { store, work: getWork() });
  return [`${pairs} pairs are in ${folder}. Open ${keyFile} only when all choices are written down`];
}

/** What would make the skill of a task stop in its folder. Uses the plugin of today, without a copy. */
function proveFolders(sets, office) {
  for (const set of sets) {
    for (const name of tasksOf(set)) {
      const folder = path.join(office, 'grading', `folder-${name}`);
      const task = loadTask(set, name);
      fs.rmSync(folder, { recursive: true, force: true });
      fs.mkdirSync(folder, { recursive: true });
      buildFixture(folder, set, task);
      const stops = checkWithPlugin(folder, set, task, { folder: REPOSITORY });
      fs.rmSync(folder, { recursive: true, force: true });
      console.log(`${set} ${name}, folder: ${stops.length ? stops.join('; ') : 'nothing makes the skill stop'}`);
    }
  }
}

/** Prints each line at once, because all of it takes many minutes. */
function prove([only]) {
  const work = getWork();
  const { office } = placesOf(work);
  const sets = only ? [only] : ['c1', 'c5', 'c8'];
  readTools(work);
  linkPackages(work);
  proveFolders(sets, office);
  for (const set of sets.filter((one) => one !== 'c1')) {
    const top = path.join(EVALS, 'scenarios', set, 'reference');
    const files = Object.fromEntries(listFiles(top).map((rel) => [rel, fs.readFileSync(path.join(top, rel), 'utf8')]));
    for (const name of tasksOf(set)) {
      const task = loadTask(set, name);
      for (const [kind, given] of Object.entries({ good: files, bad: {} })) {
        const { status: state, types, unit, hidden } = runApp(path.join(office, 'grading', `prove-${name}`), set, task, { files: given }, { bench: work });
        console.log(`${set} ${name}, ${kind}: ${state}, ${hidden.passed.length} of ${Object.keys(task.hidden).length} criteria, types ${types.isPassed ? 'right' : 'wrong'}, unit tests ${unit.isPassed ? 'pass' : 'fail'}`);
        if (kind === 'good' && hidden.problems.length) console.log(hidden.problems.map((problem) => `  ${problem}`).join('\n'));
      }
    }
  }
  return ['A good solution has to meet all criteria, and the untouched app only few of them'];
}

function records({ plugin }) {
  if (store.all().length) throw stop('There are runs already. The folders of the tasks do not change any more');
  makeRecords({ plugin: plugin && path.resolve(plugin) });
  return ['The records are made. Look at the changes, then run: node evals/runner/run.cjs freeze'];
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
  setup: (rest, options) => setup(options), next: (rest, options) => next(options), take, grade, status, report, blind: (rest, options) => blind(options), prove, records: (rest, options) => records(options), freeze: (rest, options) => freeze(options),
};
const text = { type: 'string' };
const OPTIONS = { work: text, set: text, runs: text, plugin: text, transcript: text, incomplete: text, correction: text, again: { type: 'boolean' }, 'never-started': { type: 'boolean' } };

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
