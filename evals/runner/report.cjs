'use strict';

const path = require('node:path');
const { EVALS, readJson } = require('./files.cjs');
const { SETS, plan, runsOf } = require('./plan.cjs');
const { decide, decideChoices } = require('./rule.cjs');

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
    return grade?.status === 'done' ? [{ ...grade, task: run.task, side: run.side, tokens: run.tokens, violations: grade.violations?.length ?? 0 }] : [];
  });
}
const resultOf = (store, set) => (set === 'find-skill' ? decideChoices(gradedRuns(store, set), runsOf(set).length) : decide(set, gradedRuns(store, set)));

function describe(result) {
  if (result.found) return `Found ${result.found}, the right one ${result.right}. Wrongly for a near miss ${result.near}, for the server ${result.backend}`;
  if (!result.pairs?.length) return '-';
  return `Mean difference ${result.mean} points, ahead in ${result.ahead} and behind in ${result.behind} of ${result.pairs.length} tasks. Tokens ${result.tokens.with} with, ${result.tokens.without} without`;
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
    'Only a set that passed may be called evaluated. C8 describes its four tasks and proves nothing beyond them.',
    ...results.filter(({ result }) => result.pairs?.length).flatMap(({ set, result }) => [
      `### ${set}`, table(['Task', 'With', 'Without', 'Difference'], result.pairs.map((pair) => [pair.task, pair.with, pair.without, pair.difference])),
    ]),
    '## Cases of behavior', table(['Case', 'What', 'State'], cases.map(({ id, title, status, coveredBy }) => [id, title, status ?? `in ${coveredBy}`])),
    '## Repaired graders', corrections.map(({ date, reason, files }) => `- ${date}: ${reason} (${files.join(', ')})`).join('\n') || 'None.',
    '## All runs',
    records.length ? table(['Run', 'State', 'Points', 'Tokens', 'Minutes', 'Violations, or why it does not count'], records.map((run) => {
      const grade = store.grade(run.id);
      const score = grade?.earlier ? `${grade.score} (before a repair: ${grade.earlier.join(', ')})` : grade?.score;
      const points = score ?? (grade?.choice ? `${grade.choice}${grade.isRight ? '' : ' (wrong)'}` : '-');
      return [run.isPilot ? `${run.id} (pilot, does not count)` : run.id, run.status, points, run.tokens ?? '-', run.minutes ?? '-', cell(run.status === 'incomplete' ? run.reason : grade?.reason ?? (grade?.violations ?? []).join('; '))];
    })) : 'None yet.',
  ];
  return `${parts.join('\n\n')}\n`;
}

module.exports = { WORDS, gradedRuns, renderReport, resultOf };
