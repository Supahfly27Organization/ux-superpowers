'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { sha256 } = require('../../scripts/lib/hash.cjs');
const { EVALS, readJson } = require('./files.cjs');

// Which runs there are, and in which mixed order. The order follows from the seed in plan.json, so it is known before the first run.

const plan = readJson(path.join(EVALS, 'scenarios/plan.json'));
const requests = () => readJson(path.join(EVALS, 'scenarios/find-skill/requests.json'));
const SETS = Object.keys(plan.sets);

const rank = (...parts) => sha256([plan.seed, ...parts].join('|'));
/** The same list in an order that only the seed decides. */
const mix = (list, ...parts) => list.map((item) => [rank(...parts, JSON.stringify(item)), item]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, item]) => item);

const tasksOf = (set) => fs.readdirSync(path.join(EVALS, 'scenarios', set)).filter((name) => /^[pt]\d-/.test(name)).sort();
/** A name for the folder that says nothing about the side, the task or the comparison. */
const withName = (run) => ({ ...run, name: `job-${rank('name', run.id).slice(0, 8)}` });
function comparison(set, task, repeat) {
  return mix(['with', 'without'], set, task, repeat).map((side) => withName({ id: `${set}.${task}.${side}.${repeat}`, set, task, side, repeat }));
}
const choice = (task) => withName({ id: `find-skill.${task}`, set: 'find-skill', task, side: 'with', repeat: 1 });

/** The runs of a set in their order. Both sides of a task follow each other, so that a stop leaves few halves. "pilot" is one run of each kind. */
function runsOf(set) {
  if (set === 'pilot') {
    const pairs = ['c1', 'c5', 'c8'].flatMap((one) => comparison(one, tasksOf(one).find((name) => name.startsWith('p')), 0));
    return [...pairs, choice(requests().pilot.id)];
  }
  if (!SETS.includes(set)) throw new Error(`There is no set "${set}". Use pilot, ${SETS.join(', ')}`);
  if (set === 'find-skill') return mix(requests().requests.map(({ id }) => id), set).map(choice);
  const tasks = tasksOf(set).filter((name) => name.startsWith('t'));
  const rounds = Array.from({ length: plan.sets[set].repeats }, (_, i) => i + 1);
  return rounds.flatMap((repeat) => mix(tasks, set, repeat).flatMap((task) => comparison(set, task, repeat)));
}
const allRuns = () => ['pilot', ...SETS].flatMap((set) => runsOf(set).map((run) => ({ ...run, isPilot: set === 'pilot' })));

module.exports = { SETS, allRuns, plan, requests, runsOf, tasksOf };
