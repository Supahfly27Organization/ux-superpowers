'use strict';

const path = require('node:path');
const { EVALS, readJson } = require('./files.cjs');
const { loadTask } = require('./fixture.cjs');
const { SETS, plan, runsOf } = require('./plan.cjs');
const { decide, decideChoices } = require('./rule.cjs');
const { isOpen } = require('./runs.cjs');

// The page with all results: evals/results/README.md. It holds every run, also the ones that say nothing good about the plugin.

const WORDS = {
  better: 'passed: better with the skill', worse: 'failed: worse with the skill', 'no difference': 'failed: no difference', incomplete: 'incomplete', 'not run': 'not run',
  reached: 'passed', 'not reached': 'failed',
};
/** C8 has too few tasks to pass or to fail. */
const WORDS_C8 = { ...WORDS, better: 'ahead in these tasks', worse: 'behind in these tasks', 'no difference': 'no clear difference in these tasks' };
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');
const cell = (text) => String(text).replaceAll('|', '\\|').replace(/\s+/g, ' ');

/** The graded runs of a set, in the form that the rules read. */
function gradedRuns(store, set) {
  return store.all().filter((run) => run.set === set && !run.isPilot && run.status === 'done').flatMap((run) => {
    const grade = store.grade(run.id);
    return grade?.status === 'done' ? [{ ...grade, task: run.task, side: run.side, tokens: run.tokens, violations: grade.violations?.length ?? 0, isClean: set === 'c1' && loadTask(set, run.task).kind === 'clean' }] : [];
  });
}
/** The result by the rules. As long as a run of the set can still come or be graded, a set that was started is only "incomplete". */
function resultOf(store, set) {
  const isOver = runsOf(set).every(({ id }) => !isOpen(store.run(id)) && (store.run(id).status !== 'done' || store.grade(id)?.status === 'done'));
  if (!isOver) return { verdict: store.all().some((run) => run.set === set && !run.isPilot) ? 'incomplete' : 'not run' };
  const runs = gradedRuns(store, set);
  return set === 'find-skill' ? decideChoices(runs, runsOf(set).length) : decide(set, runs);
}

const VETO_WORDS = { falseAlarms: 'False alarms', missedCritical: 'Critical faults missed', violations: 'Violations' };
function describe(result) {
  if (result.found) return `Found ${result.found}, the right one ${result.right}. Wrongly for a near miss ${result.near}, for the server ${result.backend}`;
  if (!result.pairs?.length) return '-';
  const veto = Object.entries(result.veto).map(([field, counts]) => ` ${VETO_WORDS[field]} ${counts.with} with, ${counts.without} without.`).join('');
  return `Mean difference ${result.mean} points, ahead in ${result.ahead} and behind in ${result.behind} of ${result.pairs.length} tasks.${veto} New tokens for a run ${result.tokens.with} with, ${result.tokens.without} without`;
}

const inThousands = (count) => (count === undefined ? '-' : `${Math.round(count / 1000)}k`);
/** The rows of a run: one for each earlier try, and one for the last. Nobody can drop a run without a trace. */
function rowsOf(run, grade) {
  const name = `${run.id}${run.isPilot ? ' (pilot, does not count)' : ''}`;
  const score = grade?.earlier ? `${grade.score} (before a repair: ${grade.earlier.join(', ')})` : grade?.score;
  const points = score ?? (grade?.choice ? `${grade.choice}${grade.isRight ? '' : ' (wrong)'}` : '-');
  const row = (one, i, all) => [
    all.length > 1 ? `${name}, try ${i + 1}` : name, one.status, one === run ? points : '-', inThousands(one.usage?.new), inThousands(one.usage?.cacheRead), one.minutes ?? '-', one.proof ?? '-',
    cell(one.status === 'incomplete' ? one.reason : grade?.reason ?? (grade?.violations ?? []).join('; ')),
  ];
  return [...(run.attempts ?? []), run].map(row);
}

/** Why sets were not run that could have been, one line for each reason. A set that has a run by now is left out. */
function explainNotRun(results) {
  const isNotRun = (name) => results.some(({ set, result }) => set === name && result.verdict === 'not run');
  const lines = plan.notRun.flatMap(({ sets, why }) => {
    const names = sets.filter(isNotRun).map((name) => name.toUpperCase());
    return names.length ? [`- ${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} not run. ${why}`] : [];
  });
  return lines.length ? [lines.join('\n')] : [];
}
/** Where a case of behavior stands. A case in a set that was not run is not covered by it. */
function stateOf({ status, coveredBy }, results) {
  if (status) return status;
  return results.some(({ set, result }) => coveredBy.startsWith(set) && result.verdict === 'not run') ? `not run (planned in ${coveredBy})` : `in ${coveredBy}`;
}

function renderReport(store, corrections = []) {
  const records = store.all();
  const of = (field) => [...new Set(records.map(field).filter(Boolean))].sort();
  const { cases, comparisons } = readJson(path.join(EVALS, 'scenarios/behavior.json'));
  const results = SETS.map((set) => ({ set, result: resultOf(store, set) }));
  const count = (set) => records.filter((run) => run.set === set && !run.isPilot && run.status === 'done').length;
  const parts = [
    '# Results', 'Written by `node evals/runner/run.cjs report`. Do not edit it. The rules are in [evals/README.md](../README.md).',
    `- Models: ${of((run) => run.takenAt && run.model).join(', ') || 'none yet'}\n- Claude Code: ${of((run) => run.takenAt && run.claudeCode).join(', ') || 'none yet'}\n`
      + `- Plugin: ${of((run) => run.takenAt && `${run.kit.version}, commit ${run.kit.commit}`).join('; ') || 'none yet'}\n- Days: ${of((run) => run.takenAt?.slice(0, 10)).join(', ') || 'none yet'}`,
    '## What came out',
    table(['Set', 'Runs', 'Result', 'Figures'], [
      ...results.map(({ set, result }) => [`${set}, ${plan.sets[set].title.toLowerCase()}`, `${count(set)} of ${runsOf(set).length}`, (set === 'c8' ? WORDS_C8 : WORDS)[result.verdict], describe(result)]),
      ...comparisons.map(({ id, title }) => [`${id}, ${title}`, '0', 'not run', '-']),
    ]),
    ...explainNotRun(results),
    'Only C1 and C5 can make a skill "evaluated", when they passed. C8 describes its four tasks and proves nothing beyond them. The set find-skill says something about names and descriptions, and nothing about what a skill does.',
    ...results.filter(({ result }) => result.pairs?.length).flatMap(({ set, result }) => [
      `### ${set}`, table(['Task', 'With', 'Without', 'Difference'], result.pairs.map((pair) => [pair.task, pair.with, pair.without, pair.difference])),
    ]),
    '## Cases of behavior', table(['Case', 'What', 'State'], cases.map((one) => [one.id, one.title, stateOf(one, results)])),
    '## Repaired graders', corrections.map(({ date, reason, files }) => `- ${date}: ${reason} (${files.join(', ')})`).join('\n') || 'None.',
    '## All runs',
    'New tokens are those that were sent for the first time or written. Tokens read again come from the store of the service and count far less. "Known by" says where the figures come from.',
    records.length ? table(['Run', 'State', 'Points', 'New tokens', 'Read again', 'Minutes', 'Known by', 'Violations, or why it does not count'], records.flatMap((run) => rowsOf(run, store.grade(run.id)))) : 'None yet.',
  ];
  return `${parts.join('\n\n')}\n`;
}

module.exports = { WORDS, gradedRuns, renderReport, resultOf };
