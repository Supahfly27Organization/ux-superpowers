'use strict';

// The decision rules. They were written down before the first run, together with README.md. Do not change them after it.

/**
 * `tasks`: how many tasks decide. `lead`: from how many points on a side is ahead in one. `ahead`: in how many it has to be ahead. `behind`: in
 * how many it may be behind. `mean`: how large the mean difference has to be. `veto`: what the better side must not have more of. `clean`: how
 * many tasks without a fault there are, which only count for the veto.
 */
const RULES = {
  c1: { tasks: 6, repeats: 1, lead: 5, mean: 15, ahead: 6, clean: 2, veto: ['falseAlarms', 'missedCritical', 'violations'] },
  c5: { tasks: 8, repeats: 1, lead: 5, mean: 15, ahead: 7, veto: ['violations'] },
  c8: { tasks: 4, repeats: 3, lead: 5, mean: 15, ahead: 3, behind: 0, least: 2, veto: [] },
};
/** For the 60 short requests. A share, or a number of wrong ones that is allowed. */
const CHOICE_RULE = { found: 0.8, right: 0.85, near: 0.1, backend: 0 };

const sumOf = (list) => list.reduce((sum, value) => sum + value, 0);
const meanOf = (list) => sumOf(list) / list.length;
const round = (value) => Math.round(value * 10) / 10;

/** The chance that one side is ahead in at least `ahead` of `tasks` tasks when the skill does nothing and no task ends in a draw. */
function chanceOf(tasks, ahead) {
  const ways = (n, k) => (k === 0 ? 1 : (ways(n - 1, k - 1) * n) / k);
  return sumOf(Array.from({ length: tasks - ahead + 1 }, (_, i) => ways(tasks, ahead + i))) / 2 ** tasks;
}

/** The runs of each task on both sides, from [{task, side, score, ...}]. Only tasks with enough runs on both sides. */
function pairTasks(runs, least) {
  return [...new Set(runs.map(({ task }) => task))].sort().map((task) => {
    const of = (side) => runs.filter((run) => run.task === task && run.side === side);
    return { task, with: of('with'), without: of('without') };
  }).filter((pair) => pair.with.length >= least && pair.without.length >= least);
}

/**
 * Gives {verdict, pairs, mean, ahead, behind, veto, tokens}. The verdict is "better", "worse", "no difference", "incomplete" or "not run".
 * A run on a screen without a fault has `isClean`.
 */
function decide(set, runs) {
  const rule = RULES[set];
  if (!runs.length) return { verdict: 'not run', pairs: [] };
  const complete = pairTasks(runs, rule.least ?? rule.repeats);
  const isClean = (pair) => pair.with.some((run) => run.isClean);
  const pairs = complete.filter((pair) => !isClean(pair)).map((pair) => {
    const [a, b] = [pair.with, pair.without].map((side) => meanOf(side.map(({ score }) => score)));
    return { task: pair.task, with: round(a), without: round(b), difference: round(a - b) };
  });
  // Only complete pairs are compared. Otherwise the side with more runs has more of everything.
  const total = (side, field) => sumOf(complete.flatMap((pair) => pair[side]).map((run) => run[field] ?? 0));
  const veto = Object.fromEntries(rule.veto.map((field) => [field, { with: total('with', field), without: total('without', field) }]));
  const isCareful = (side, other) => Object.values(veto).every((counts) => counts[side] <= counts[other]);
  if (!pairs.length) return { verdict: 'incomplete', pairs };
  const mean = round(meanOf(pairs.map(({ difference }) => difference)));
  const ahead = pairs.filter(({ difference }) => difference >= rule.lead).length;
  const behind = pairs.filter(({ difference }) => difference <= -rule.lead).length;
  const usual = (side) => Math.round(meanOf(complete.flatMap((pair) => pair[side]).map(({ tokens }) => tokens)));
  const result = { pairs, mean, ahead, behind, veto, tokens: { with: usual('with'), without: usual('without') } };
  if (pairs.length < rule.ahead) {
    // Some pairs are missing. When neither side could reach the limit with them either, the result is known.
    const canWin = (leads, trails) => leads + rule.tasks - pairs.length >= rule.ahead && trails <= (rule.behind ?? Infinity);
    return { verdict: canWin(ahead, behind) || canWin(behind, ahead) ? 'incomplete' : 'no difference', ...result };
  }
  const isClear = (size, leads, trails) => size >= rule.mean && leads >= rule.ahead && trails <= (rule.behind ?? Infinity);
  const winner = (isClear(mean, ahead, behind) && isCareful('with', 'without') && 'better') || (isClear(-mean, behind, ahead) && isCareful('without', 'with') && 'worse');
  if (!winner) return { verdict: 'no difference', ...result };
  // Without the clean screens nobody knows whether the side that found more also blames more.
  return { verdict: complete.filter(isClean).length < (rule.clean ?? 0) ? 'incomplete' : winner, ...result };
}

/** The same for the short requests: [{kind: "wanted" | "near" | "backend", isOwn, isRight}]. */
function decideChoices(runs, total) {
  if (!runs.length) return { verdict: 'not run' };
  const of = (kind) => runs.filter((run) => run.kind === kind);
  const [wanted, near, backend] = ['wanted', 'near', 'backend'].map(of);
  const found = wanted.filter(({ isOwn }) => isOwn);
  const share = (part, all) => (all.length ? part.length / all.length : 0);
  const result = {
    found: `${found.length} of ${wanted.length}`, right: `${found.filter(({ isRight }) => isRight).length} of ${found.length}`,
    near: `${near.filter(({ isOwn }) => isOwn).length} of ${near.length}`, backend: `${backend.filter(({ isOwn }) => isOwn).length} of ${backend.length}`,
  };
  if (runs.length < total) return { verdict: 'incomplete', ...result };
  const isMet = share(found, wanted) >= CHOICE_RULE.found && share(found.filter(({ isRight }) => isRight), found) >= CHOICE_RULE.right
    && share(near.filter(({ isOwn }) => isOwn), near) <= CHOICE_RULE.near && backend.filter(({ isOwn }) => isOwn).length <= CHOICE_RULE.backend;
  return { verdict: isMet ? 'reached' : 'not reached', ...result };
}

module.exports = { CHOICE_RULE, RULES, chanceOf, decide, decideChoices };
