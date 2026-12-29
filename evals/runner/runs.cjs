'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { LIMITS, compareFolder, copyFolder, hashFolder, readJson, runNode, writeFile } = require('./files.cjs');
const { buildFixture, loadTask, taskFolder } = require('./fixture.cjs');
const { kitVersion, listSkills, placeKit } = require('./kit.cjs');
const { plan, requests, runsOf } = require('./plan.cjs');
const { choice, writePrompt } = require('./prompt.cjs');
const { withoutPlaces } = require('./store.cjs');
const { explainSteps, readTranscript } = require('./transcript.cjs');

// Prepares runs and takes their results in. It never starts a model: a person or the main session gives the prompt to an agent.

const MOST_TRIES = 2;
const stop = (message) => Object.assign(new Error(message), { isExpected: true });
const stateFile = (work, name) => path.join(work, 'state', `${name}.json`);

// ---- Preparing

/** The version of the plugin for a set: the one of its first run. A later version would be another skill. */
function kitFor(set, { work, store, commit, repository }) {
  const first = store.all().find((run) => run.set === set && !run.isPilot && run.kit);
  const now = placeKit(work, repository);
  if (!first) return { ...now, commit };
  if (first.kit.hash === now.hash) return { ...now, commit: first.kit.commit };
  const folder = path.join(work, `kit-${first.kit.hash.slice(0, 8)}`);
  if (fs.existsSync(folder)) return { folder, hash: first.kit.hash, commit: first.kit.commit };
  throw stop(`The set ${set} was started with the plugin of commit ${first.kit.commit}, and the plugin has changed since. Check that commit out in another folder, and run this from there`);
}

/** The three pictures of a C1 screen. They are drawn once, so both sides get the same bytes. */
function addPictures(work, task, folder) {
  const store = path.join(work, 'screens', task.name);
  if (!fs.existsSync(path.join(store, '1280.png'))) {
    fs.mkdirSync(store, { recursive: true });
    const { exit, out } = runNode([path.join(__dirname, 'pictures.mjs'), path.join(taskFolder('c1', task.name), 'folder/screen.html'), store], { cwd: work });
    if (exit !== 0) throw stop(`The pictures of ${task.name} could not be drawn. Run "setup" and its commands first. ${out.slice(0, 500)}`);
  }
  copyFolder(store, path.join(folder, 'pictures'));
}

/** Why a set cannot run with this version of the plugin, or null. */
function explainMissing(set, kitFolder) {
  if (set !== 'find-skill') return fs.existsSync(path.join(kitFolder, plan.sets[set].skill)) ? null : `The plugin has no ${plan.sets[set].skill} yet. Run ${set} when it is merged`;
  const { requests: list, pilot } = requests();
  const names = listSkills(kitFolder).map(({ name }) => name);
  const missing = [...new Set([...list, pilot].flatMap(({ expect }) => expect))].filter((name) => !names.includes(name));
  return missing.length ? `The plugin does not have all skills yet: ${missing.join(', ')}. Run ${set} when they are merged` : null;
}

function prepareChoice(run, kit) {
  const { requests: list, pilot, others } = requests();
  const skills = listSkills(kit.folder);
  const request = [...list, pilot].find(({ id }) => id === run.task);
  return choice(request, [...skills, ...others].sort((a, b) => (a.name < b.name ? -1 : 1)));
}

/** Makes the folder and the prompt of a run, and records that it is on its way. `addScreens` is for tests without a browser. */
function prepareRun(run, { work, store, commit, claudeCode = null, repository, addScreens = addPictures }) {
  const kit = kitFor(run.set, { work, store, commit, repository });
  const { skill } = plan.sets[run.set];
  const old = store.run(run.id);
  const folder = path.join(work, 'runs', run.name);
  const promptFile = path.join(work, 'prompts', `${run.name}.txt`);
  let before = {};
  if (run.set === 'find-skill') writeFile(promptFile, prepareChoice(run, kit));
  else {
    const task = loadTask(run.set, run.task);
    fs.rmSync(folder, { recursive: true, force: true });
    fs.mkdirSync(folder, { recursive: true });
    buildFixture(folder, run.set, task);
    if (run.set === 'c1') addScreens(work, task, folder);
    before = hashFolder(folder);
    writeFile(promptFile, writePrompt({ set: run.set, task, folder, kit: run.side === 'with' ? kit.folder : null, skill }));
  }
  writeFile(stateFile(work, run.name), { id: run.id, folder, kitFolder: kit.folder, before });
  const record = {
    ...run, status: 'prepared', tries: (old?.tries ?? 0) + 1, earlier: [...(old?.earlier ?? []), ...(old ? [old.reason] : [])],
    model: plan.model.id, kit: { hash: kit.hash, version: kitVersion(kit.folder), commit: kit.commit }, claudeCode, preparedAt: new Date().toISOString(),
  };
  store.save(run.id, 'run.json', record);
  return { ...record, folder, promptFile };
}

const isOpen = (record) => !record || (record.status === 'incomplete' && record.tries < MOST_TRIES);

/** Prepares the next runs of a set, at most `count`. Gives {prepared, missing}: `missing` says which runs wait for a skill. */
function prepareNext(set, count, options) {
  if (!Number.isInteger(count) || count < 1 || count > plan.mostInOneGo) throw stop(`--runs has to be from 1 to ${plan.mostInOneGo}`);
  const waiting = options.store.all().filter(({ status }) => status === 'prepared');
  if (waiting.length) throw stop(`These runs are prepared, and their results are not in yet: ${waiting.map(({ name }) => name).join(', ')}. Take them in first, or give them up with: take <name> --incomplete "<reason>"`);
  const open = runsOf(set).filter((run) => isOpen(options.store.run(run.id)));
  const reasons = Object.fromEntries([...new Set(open.map((run) => run.set))].map((one) => [one, explainMissing(one, kitFor(one, options).folder)]));
  const missing = Object.values(reasons).filter(Boolean);
  const ready = open.filter((run) => !reasons[run.set]);
  if (open.length && !ready.length) throw stop(missing.join('. '));
  return { prepared: ready.slice(0, count).map((run) => prepareRun({ ...run, isPilot: set === 'pilot' }, options)), missing };
}

// ---- Taking in

/** The last line about guides, without the rest of the message, and the message without it. Graders and people only see the second part. */
function splitMessage(message) {
  const at = message.search(/^[\s*_>-]*guides read\W/im);
  return at < 0 ? { text: message, guides: null } : { text: message.slice(0, at).trimEnd(), guides: message.slice(at) };
}

/** Why a run does not count, by the word of the agent: the skill was not read, or the other side read it. */
function explainVoid({ set, side }, guides, kitFolder) {
  if (set === 'find-skill') return null;
  if (guides === null) return 'The message has no line "Guides read:", so nobody can tell whether the skill was used';
  const text = guides.replaceAll('\\', '/');
  const kit = path.basename(kitFolder);
  if (side === 'without') return text.includes(kit) || /ux-superpowers\/(?:skills|agents|scripts)\//.test(text) ? 'The side without the plugin read the plugin' : null;
  const skill = plan.sets[set].skill.split('/').slice(-2).join('/');
  return text.includes(kit) && text.includes(skill) ? null : 'The side with the plugin did not read the skill';
}

const find = (store, name) => {
  const record = store.all().find((run) => run.name === name || run.id === name);
  if (!record) throw stop(`There is no run "${name}"`);
  return record;
};

function giveUp(store, name, reason) {
  const record = find(store, name);
  if (record.status === 'done') throw stop(`${name} has a result, and a result is never repeated`);
  if (record.status !== 'prepared') throw stop(`${name} is ${record.status} already: ${record.reason}`);
  const next = { ...record, status: 'incomplete', reason };
  store.save(record.id, 'run.json', next);
  return next;
}

/** Stores the message, the figures and what the agent wrote. A run with a result is never taken in again. */
function takeRun(name, { message, tokens, minutes, model, transcript }, { work, store }) {
  const record = find(store, name);
  if (record.status !== 'prepared') throw stop(`${name} is ${record.status}, not prepared. A result is never taken in twice`);
  if (![tokens, minutes].every((figure) => Number.isFinite(figure) && figure > 0)) throw stop('Give the figures of the run: --tokens <n> --minutes <n>');
  if (!message.trim()) throw stop('The message of the agent is empty. If it broke off: take <name> --incomplete "<reason>"');
  const { folder, kitFolder, before } = readJson(stateFile(work, record.name));
  const clean = (text) => withoutPlaces(text, { folder, kit: kitFolder, work });
  const steps = transcript ? readTranscript(transcript) : null;
  if (transcript && !steps) throw stop('The transcript holds no steps of an agent. It is a file with one JSON object in each line');
  if (!steps && !model) throw stop('Say how the model is known: --transcript <file with the steps of the agent>, or --model <id>');
  const figures = { tokens, minutes, model: steps ? steps.models.join(', ') : model, checkedBy: steps ? 'its steps' : 'its own word', takenAt: new Date().toISOString() };
  const { text, guides } = splitMessage(message);
  store.save(record.id, 'message.md', `${clean(text)}\n`);
  const bySteps = () => explainSteps(steps, { ...record, skill: plan.sets[record.set].skill, kit: path.basename(kitFolder), model: plan.model.id });
  const byWord = () => (model.startsWith(plan.model.id) ? explainVoid(record, guides, kitFolder) : `The run used ${model}, and all runs use ${plan.model.id}`);
  const reason = steps ? bySteps() : byWord();
  if (reason) {
    const next = { ...record, ...figures, status: 'incomplete', reason };
    store.save(record.id, 'run.json', next);
    return next;
  }
  let files = {};
  if (record.set !== 'find-skill') {
    const { changed, removed } = compareFolder(folder, before);
    const isKept = (rel) => fs.statSync(path.join(folder, rel)).size <= LIMITS.file && !fs.readFileSync(path.join(folder, rel)).includes(0);
    const kept = changed.filter(isKept).slice(0, LIMITS.files);
    store.clear(record.id);
    // With .txt behind it, no tool of this repository takes a stored test or package.json for its own.
    for (const rel of kept) store.save(record.id, `files/${rel}.txt`, clean(fs.readFileSync(path.join(folder, rel), 'utf8')));
    files = { changed: kept, removed, leftOut: changed.filter((rel) => !kept.includes(rel)) };
    // The next agent must not find it beside its own folder.
    const archive = path.join(work, 'archive', `${record.name}-${record.tries}`);
    fs.rmSync(archive, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(archive), { recursive: true });
    try {
      fs.renameSync(folder, archive);
    } catch (error) {
      throw stop(`The folder ${folder} cannot be moved away (${error.code}). End the programs that still use it, such as a dev server, and take the run in again`);
    }
  }
  const next = { ...record, ...figures, status: 'done', guides: guides && clean(guides).trim(), ...files };
  store.save(record.id, 'run.json', next);
  return next;
}

module.exports = { MOST_TRIES, explainVoid, giveUp, prepareNext, prepareRun, splitMessage, takeRun };
