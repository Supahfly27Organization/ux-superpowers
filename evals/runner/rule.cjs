'use strict';

// The decision rules. They were written down before the first run, together with README.md. Do not change them after it.

/** `lead`: from how many points on a side is ahead in a task. `mean`: how large the mean difference has to be. `tasks`: ahead in how many. */
const RULES = {
  c1: { tasks: 8, repeats: 1, lead: 5, mean: 15, ahead: 7 },
  c5: { tasks: 8, repeats: 1, lead: 5, mean: 15, ahead: 7 },
  c8: { tasks: 4, repeats: 3, lead: 5, mean: 15, ahead: 3, behind: 0, least: 2 },
};
/** For the 60 short requests. A share, or a number of wrong ones that is allowed. */
const CHOICE_RULE = { found: 0.8, right: 0.85, near: 0.1, backend: 0 };

const meanOf = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
const round = (value) => Math.round(value * 10) / 10;

/** The scores of each task on both sides, from the graded runs [{task, side, score, violations, missedCritical, tokens}]. */
function pairTasks(runs) {
  const tasks = [...new Set(runs.map(({ task }) => task))].sort();
  return tasks.map((task) => {
    const of = (side) => runs.filter((run) => run.task === task && run.side === side);
    return { task, with: of('with'), without: of('without') };
  });
}

/**
 * Gives {verdict, pairs, mean, ahead, behind, tokens}. The verdict is "better", "worse", "no difference", "incomplete" or "not run".
 * More violations, or more critical faults missed, than the other side keeps a side from being the better one.
 */
function decide(set, runs) {
  const rule = RULES[set];
  if (!runs.length) return { verdict: 'not run', pairs: [] };
  const least = rule.least ?? rule.repeats;
  const pairs = pairTasks(runs).filter((pair) => pair.with.length >= least && pair.without.length >= least).map((pair) => {
    const [a, b] = [pair.with, pair.without].map((side) => meanOf(side.map(({ score }) => score)));
    return { task: pair.task, with: round(a), without: round(b), difference: round(a - b) };
  });
  if (!pairs.length) return { verdict: 'incomplete', pairs };
  const usual = (side, field) => meanOf(runs.filter((run) => run.side === side).map((run) => run[field] ?? 0));
  const isCareful = (side, other) => ['violations', 'missedCritical'].every((field) => usual(side, field) <= usual(other, field));
  const mean = round(meanOf(pairs.map(({ difference }) => difference)));
  const ahead = pairs.filter(({ difference }) => difference >= rule.lead).length;
  const behind = pairs.filter(({ difference }) => difference <= -rule.lead).length;
  const isClear = (size, leads, trails) => size >= rule.mean && leads >= rule.ahead && trails <= (rule.behind ?? Infinity);
  const tokens = ['with', 'without'].map((side) => Math.round(meanOf(runs.filter((run) => run.side === side).map((run) => run.tokens))));
  const result = { pairs, mean, ahead, behind, tokens: { with: tokens[0], without: tokens[1] } };
  if (isClear(mean, ahead, behind) && isCareful('with', 'without')) return { verdict: 'better', ...result };
  if (isClear(-mean, behind, ahead) && isCareful('without', 'with')) return { verdict: 'worse', ...result };
  // With fewer pairs than have to be ahead, nothing could be better. With one more, a missing pair is no way out of "no difference".
  return { verdict: pairs.length < rule.ahead ? 'incomplete' : 'no difference', ...result };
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

module.exports = { CHOICE_RULE, RULES, decide, decideChoices };
