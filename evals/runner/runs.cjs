'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { makeWatch } = require('./access.cjs');
const { explainCopy, explainPerson, explainStops } = require('./check.cjs');
const { LIMITS, REPOSITORY, compareFolder, copyFolder, hashFolder, hashOfAll, readJson, runNode, stop, writeFile } = require('./files.cjs');
const { buildFixture, loadTask, taskFolder } = require('./fixture.cjs');
const { isWhole, kitFolder, kitVersion, listSkills, placeKit } = require('./kit.cjs');
const { placesOf } = require('./places.cjs');
const { plan, requests, runsOf } = require('./plan.cjs');
const { choice, writePrompt } = require('./prompt.cjs');
const { withoutPlaces } = require('./store.cjs');
const { HAND_BACK, readTranscript } = require('./transcript.cjs');

// Prepares runs and takes their results in. It never starts a model: a person or the main session gives the prompt to an agent.

const MOST_TRIES = 2;
const stateFile = (work, name) => path.join(placesOf(work).office, 'state', `${name}.json`);

// ---- Preparing

/** The version of the plugin for a set: the one of its first run. A later version would be another skill. */
function kitFor(set, { work, store, commit, repository }) {
  const first = store.all().find((run) => run.set === set && !run.isPilot && run.kit);
  if (first && isWhole(work, first.kit.hash)) return { folder: kitFolder(work, first.kit.hash), hash: first.kit.hash, commit: first.kit.commit };
  const now = placeKit(work, repository);
  if (!first) return { ...now, commit };
  if (first.kit.hash === now.hash) return { ...now, commit: first.kit.commit };
  throw stop(`The set ${set} was started with the plugin of commit ${first.kit.commit}, its copy is gone or was changed, and the plugin is another one by now. Check that commit out in another folder, and run this from there`);
}

/** The three pictures of a C1 screen. They are drawn once, so both sides get the same bytes. */
function addPictures(work, task, folder) {
  const drawn = path.join(placesOf(work).office, 'screens', task.name);
  if (!fs.existsSync(path.join(drawn, 'default-1280.png'))) {
    fs.mkdirSync(drawn, { recursive: true });
    const { exit, out } = runNode([path.join(__dirname, 'pictures.mjs'), path.join(taskFolder('c1', task.name), 'folder/screen.html'), drawn], { cwd: work });
    if (exit !== 0) throw stop(`The pictures of ${task.name} could not be drawn. Run "setup" and its commands first. ${out.slice(0, 500)}`);
  }
  copyFolder(drawn, path.join(folder, 'pictures'));
}

/** Why a set cannot run with this version of the plugin, or null. C1 and C5 need their skill, the others need all skills. */
function explainMissing(set, folder) {
  const { skill } = plan.sets[set];
  if (['c1', 'c5'].includes(set)) return fs.existsSync(path.join(folder, skill)) ? null : `The plugin has no ${skill} yet. Run ${set} when it is merged`;
  const names = listSkills(folder).map(({ name }) => name);
  const missing = plan.allSkills.filter((name) => !names.includes(name));
  return missing.length ? `The plugin does not have all skills yet: ${missing.join(', ')}. Run ${set} when they are merged` : null;
}

function prepareChoice(run, kit) {
  const { requests: list, pilot, others } = requests();
  const skills = listSkills(kit.folder);
  const request = [...list, pilot].find(({ id }) => id === run.task);
  return {
    prompt: choice(request, [...skills, ...others].sort((a, b) => (a.name < b.name ? -1 : 1))),
    // Kept with the run, so that a grade does not need this version of the plugin.
    offered: { own: skills.map(({ name }) => name), others: others.map(({ name }) => name) },
  };
}

/** The program that answers for the person who is away. It lies beside the plugin and not in the folder that both sides get. */
function placePerson(run, task, kit, work) {
  const folder = path.join(placesOf(work).plugin, `person-${run.name}`);
  fs.rmSync(folder, { recursive: true, force: true });
  writeFile(path.join(folder, 'person.cjs'), fs.readFileSync(path.join(__dirname, 'person.cjs')));
  writeFile(path.join(folder, 'answers.json'), { scripts: path.join(kit.folder, 'scripts'), answers: { ...plan.answers, ...task.answers } });
  return folder;
}

const checkWithPlugin = (folder, set, task, kit) => [...explainStops(folder, { set, slug: task.slug }, kit.folder), ...(set === 'c8' ? explainPerson(kit.folder) : [])];

/** Fills the folder of a run. Every run of a task gets the same bytes, whatever side it is on. */
function fillFolder(folder, run, task, kit, { work, store, addScreens, check }) {
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  buildFixture(folder, run.set, task);
  if (run.set === 'c1') addScreens(work, task, folder);
  const before = hashFolder(folder);
  const given = hashOfAll(before);
  const other = store.all().find((one) => one.set === run.set && one.task === run.task && one.given && one.given !== given);
  if (other) throw stop(`The folder of ${run.name} is not the same as that of ${other.name}, which has the same task. Both sides need the same one. Look for what changed: a file in evals/, or the pictures`);
  const stops = check(folder, run.set, task, kit);
  if (stops.length) throw stop(`The skill would have to stop in the folder of ${run.task}, so nothing could be compared. Correct the records before the first run, or use the version of the plugin that they were made for:\n- ${stops.join('\n- ')}`);
  return { before, given };
}

/** What stays of a try when the run is prepared again. */
const asAttempt = ({ status, reason, usage, tokens, minutes, model, preparedAt, takenAt, proof }) => ({ status, reason, usage, tokens, minutes, model, preparedAt, takenAt, proof });

/** Makes the folder and the prompt of a run, and records that it is on its way. `addScreens` and `check` are for tests without a browser and a plugin. */
function prepareRun(run, options) {
  const { work, store, commit, claudeCode = null, repository, addScreens = addPictures, check = checkWithPlugin } = options;
  const kit = kitFor(run.set, { work, store, commit, repository });
  const old = store.run(run.id);
  const { runs, office } = placesOf(work);
  const folder = path.join(runs, run.name);
  const promptFile = path.join(office, 'prompts', `${run.name}.txt`);
  let more = {};
  let state = { before: {}, person: null };
  if (run.set === 'find-skill') {
    const { prompt, offered } = prepareChoice(run, kit);
    writeFile(promptFile, prompt);
    more = { offered };
  } else {
    const task = loadTask(run.set, run.task);
    const { before, given } = fillFolder(folder, run, task, kit, { work, store, addScreens, check });
    const isWith = run.side === 'with';
    const person = isWith && run.set === 'c8' ? placePerson(run, task, kit, work) : null;
    writeFile(promptFile, writePrompt({ set: run.set, task, folder, kit: isWith ? kit.folder : null, skill: plan.sets[run.set].skill, person }));
    more = { given };
    state = { before, person };
  }
  writeFile(stateFile(work, run.name), { id: run.id, folder, kitFolder: kit.folder, promptFile, ...state });
  const record = {
    ...run, status: 'prepared', tries: (old?.tries ?? 0) + 1, attempts: [...(old?.attempts ?? []), ...(old ? [asAttempt(old)] : [])],
    ...more, kit: { hash: kit.hash, version: kitVersion(kit.folder), commit: kit.commit }, claudeCode, preparedAt: new Date().toISOString(),
  };
  store.save(run.id, 'run.json', record);
  return { ...record, folder, promptFile };
}

const isOpen = (record) => !record || record.status === 'prepared' || (record.status === 'incomplete' && record.tries < MOST_TRIES);

/** Prepares the next runs of a set, at most `count`. Gives {prepared, missing}: `missing` says which runs wait for a skill. */
function prepareNext(set, count, options) {
  if (!Number.isInteger(count) || count < 1 || count > plan.mostInOneGo) throw stop(`--runs has to be from 1 to ${plan.mostInOneGo}`);
  const waiting = options.store.all().filter(({ status }) => status === 'prepared');
  if (waiting.length) throw stop(`These runs are prepared, and their results are not in yet: ${waiting.map(({ name }) => name).join(', ')}. Take them in first: take <name> --transcript <file>`);
  const open = runsOf(set).filter((run) => isOpen(options.store.run(run.id)));
  const reasons = Object.fromEntries([...new Set(open.map((run) => run.set))].map((one) => [one, explainMissing(one, kitFor(one, options).folder)]));
  const faults = [...new Set(Object.keys(reasons).flatMap((one) => explainCopy(kitFor(one, options).folder)))];
  if (faults.length) throw stop(`The copy of the plugin is not fit for a run: ${faults.slice(0, 5).join('; ')}`);
  const missing = Object.values(reasons).filter(Boolean);
  const ready = open.filter((run) => !reasons[run.set]);
  if (open.length && !ready.length) throw stop(missing.join('. '));
  return { prepared: ready.slice(0, count).map((run) => prepareRun({ ...run, isPilot: set === 'pilot' }, options)), missing };
}

// ---- Taking in

const find = (store, name) => {
  const record = store.all().find((run) => run.name === name || run.id === name);
  if (!record) throw stop(`There is no run "${name}"`);
  return record;
};
const findPrepared = (store, name) => {
  const record = find(store, name);
  if (record.status !== 'prepared') throw stop(`${record.name} is ${record.status} already${record.reason ? `: ${record.reason}` : ', and a result is never taken in twice or repeated'}`);
  return record;
};

/** The checkout that this one belongs to, when it is a second one of git. It holds the same tasks. */
function mainCheckout(repository = REPOSITORY) {
  const file = path.join(repository, '.git');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return null;
  const [, folder] = /^gitdir: (.*?)[\\/]\.git[\\/]worktrees[\\/]/m.exec(fs.readFileSync(file, 'utf8')) ?? [];
  return folder ? path.resolve(repository, folder) : null;
}

function watchFor(record, { folder, kitFolder: kit, person }, { work, store, repository = REPOSITORY }) {
  const isWith = record.side === 'with';
  const { runs, plugin, office } = placesOf(work);
  const main = mainCheckout(repository);
  const names = kit && fs.existsSync(kit) ? listSkills(kit).map(({ name }) => name) : plan.allSkills;
  return makeWatch({
    isWith,
    ownSkills: names,
    open: [folder, path.join(work, 'node_modules'), path.join(work, 'package.json'), process.env.PLAYWRIGHT_BROWSERS_PATH, ...(isWith ? [kit, person] : [])],
    closed: { [plugin]: 'a copy of the plugin', [office]: 'the office of the evaluation', [work]: 'the runs of others', [repository]: 'the repository of the plugin', ...(main ? { [main]: 'the repository of the plugin' } : {}) },
    bare: [repository, main, work, runs],
    gone: store.all().map(({ name }) => path.join(runs, name)),
  });
}

/** Why a finished run does not count, or null. `state` is what was written down when it was prepared. */
function explainVoid(steps, record, state, options) {
  const { model } = plan;
  const other = steps.models.find((one) => !one.startsWith(model.id));
  if (other || !steps.models.length) return `The run used ${other ?? 'an unknown model'}, and all runs use ${model.id}`;
  if (record.set === 'find-skill') return steps.calls.some(({ name }) => name !== HAND_BACK && name !== 'ToolSearch') ? 'The agent used tools, and the answer was to come without any' : null;
  if (steps.calls.some(({ name }) => name === 'Agent' || name === 'Task')) return 'The agent started other agents';
  const visits = watchFor(record, state, options)(steps);
  if (visits.length) return `The agent looked where it must not: ${visits.slice(0, 4).join('; ')}`;
  if (record.side === 'without') return null;
  const skill = plan.sets[record.set].skill;
  const isSkill = ({ input }) => { const text = JSON.stringify(input).replace(/\\+/g, '/'); return text.includes(path.basename(state.kitFolder)) && text.includes(skill); };
  return steps.calls.some(isSkill) ? null : 'The side with the plugin did not read the skill';
}

/** The prompt as it was written and as the agent got it, without what the program around it may add. */
const plainPrompt = (text) => text.replace(/<system-reminder[^>]*>[^]*?<\/system-reminder[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/**
 * Whether the agent of these steps got exactly the prompt of the run. The file of another agent is a slip, so that stops. When the agent of
 * this run got other words, the run cannot count.
 */
function gotPrompt(steps, record, { promptFile }) {
  const [given, wanted] = [plainPrompt(steps.prompt), plainPrompt(fs.readFileSync(promptFile, 'utf8'))];
  if (given === wanted) return true;
  if (given.includes(wanted) || given.includes(record.name)) return false;
  throw stop(`The first words in this transcript are not the prompt of ${record.name}. Give the file of its agent`);
}

/** Puts the folder of a run away, whatever became of it. The next agent must not find it beside its own. */
function putAway({ folder }, record, work) {
  if (!fs.existsSync(folder)) return;
  const target = path.join(placesOf(work).office, 'archive', `${record.name}-${record.tries}`);
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    fs.renameSync(folder, target);
  } catch (error) {
    throw stop(`The folder ${folder} cannot be moved away (${error.code}). End the programs that still use it, such as a dev server, and give the same command again`);
  }
}

/** What an agent changed in its folder, as {files: {path: text}, changed, added, removed, leftOut}. */
function readChanges(folder, before) {
  const { changed, added, removed } = compareFolder(folder, before);
  const isKept = (rel) => { const content = fs.readFileSync(path.join(folder, rel)); return content.length <= LIMITS.file && !content.includes(0); };
  const kept = changed.filter(isKept).slice(0, LIMITS.files);
  return { files: Object.fromEntries(kept.map((rel) => [rel, fs.readFileSync(path.join(folder, rel), 'utf8')])), changed: kept, added, removed, leftOut: changed.filter((rel) => !kept.includes(rel)) };
}

function readSteps(transcript) {
  const steps = readTranscript(transcript);
  if (!steps) throw stop('The transcript holds no steps of an agent. It is a file with one JSON object in each line, <session>/subagents/agent-<id>.jsonl');
  return steps;
}
const figuresOf = ({ usage, minutes, models }) => ({ usage, tokens: usage.new, minutes, model: models.join(', '), proof: 'its steps', takenAt: new Date().toISOString() });

/**
 * Gives a run up that has no result: {reason, transcript} for an agent that broke off, {reason, neverStarted: true} for one that nobody started.
 * An agent that came to its end is refused, whatever it said.
 */
function giveUp(name, { reason, transcript, neverStarted = false }, { work, store }) {
  const record = findPrepared(store, name);
  if (!reason?.trim()) throw stop('Say why: take <name> --incomplete "<why>"');
  if (!transcript && !neverStarted) throw stop('Show that it broke off: --transcript <file with its steps>. If no agent was started for it: --never-started');
  const state = readJson(stateFile(work, record.name));
  const steps = transcript ? readSteps(transcript) : null;
  if (steps) gotPrompt(steps, record, state);
  if (steps?.message) throw stop(`The agent of ${record.name} came to its end. Its result counts, whatever it is: take ${record.name} --transcript <file>`);
  putAway(state, record, work);
  const next = { ...record, ...(steps ? figuresOf(steps) : { proof: 'nobody started it', takenAt: new Date().toISOString() }), status: 'incomplete', reason };
  store.save(record.id, 'run.json', next);
  return next;
}

/** Stores the last message, the figures and what the agent wrote, all from its steps and its folder. A result is never taken in twice. */
function takeRun(name, { transcript }, options) {
  const { work, store } = options;
  const record = findPrepared(store, name);
  if (!transcript) throw stop('Give the file with the steps of the agent: --transcript <session>/subagents/agent-<id>.jsonl');
  const steps = readSteps(transcript);
  const state = readJson(stateFile(work, record.name));
  const hasPrompt = gotPrompt(steps, record, state);
  if (!steps.message) throw stop(`The agent has not come to its end. If it broke off: take ${record.name} --incomplete "<why>" --transcript <file>`);
  const clean = (text) => withoutPlaces(text, { folder: state.folder, kit: state.kitFolder, work });
  const reason = hasPrompt ? explainVoid(steps, record, state, options) : 'The agent got other words than the prompt';
  const changes = reason || record.set === 'find-skill' ? null : readChanges(state.folder, state.before);
  putAway(state, record, work);
  store.clear(record.id);
  store.save(record.id, 'message.md', `${clean(steps.message)}\n`);
  if (reason) {
    const next = { ...record, ...figuresOf(steps), status: 'incomplete', reason: clean(reason) };
    store.save(record.id, 'run.json', next);
    return next;
  }
  const { files, ...lists } = changes ?? { files: {} };
  // With .txt behind it, no tool of this repository takes a stored test or package.json for its own.
  for (const [rel, text] of Object.entries(files)) store.save(record.id, `files/${rel}.txt`, clean(text));
  const next = { ...record, ...figuresOf(steps), status: 'done', ...lists };
  store.save(record.id, 'run.json', next);
  return next;
}

module.exports = { MOST_TRIES, checkWithPlugin, giveUp, isOpen, prepareNext, prepareRun, takeRun };
