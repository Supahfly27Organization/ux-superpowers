'use strict';

const { runCheck } = require('../lib/check.cjs');

/** `ux check`. --approvers takes names in separate arguments or separated by commas or spaces. */
function checkCommand({ root, options: { base, approvers = [] } }) {
  const names = approvers.flatMap((text) => text.split(/[\s,]+/));
  const { ok, errors, warnings, project } = runCheck(root, { base, approvers: names });
  const lines = [
    `Checked the project in ${project || 'the repository root'}`,
    ...errors.map((text) => `Error: ${text}`),
    ...warnings.map((text) => `Warning: ${text}`),
  ];
  return { lines, exitCode: ok ? 0 : 1 };
}

module.exports = { checkCommand };
