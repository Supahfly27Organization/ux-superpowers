'use strict';

const { PROJECT } = require('../lib/artifacts.cjs');
const { describeProblem, isError, lint } = require('../lib/lint.cjs');
const { bullets, readFeature } = require('../lib/support.cjs');

/** `ux lint`. Only errors give the exit code 1. */
function lintCommand({ root, args: [owner], options: { json } }) {
  if (owner !== PROJECT) readFeature(root, owner); // Throws when there is no such feature.
  const problems = lint(root, owner);
  const errors = problems.filter(isError);
  const exitCode = errors.length ? 1 : 0;
  if (json) return { lines: [JSON.stringify(problems, null, 2)], exitCode };
  if (!problems.length) return { lines: [`There are no problems in ${owner}`], exitCode };
  const notes = problems.filter((problem) => !isError(problem));
  const list = (title, found) => (found.length ? [title, ...bullets(found.map(describeProblem))] : []);
  return { lines: [...list(`Errors in ${owner}:`, errors), ...list(`Notes about ${owner}:`, notes)], exitCode };
}

module.exports = { lintCommand };
