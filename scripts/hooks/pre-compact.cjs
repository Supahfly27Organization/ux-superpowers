'use strict';

const { readOverview } = require('./overview.cjs');
const { listOf, nameOf } = require('./shared.cjs');

/** Plain text: Claude Code adds it to the request for the summary, and drops JSON here. */
function handle(input, { root, now }) {
  // The context of a subagent is about a task of its own.
  if (input.agent_id) return null;
  const { inProgress, findings, pending } = readOverview(root, now);
  const parts = [
    ['features in progress', inProgress.map(({ feature }) => nameOf(feature))],
    ['open critical findings', findings.map(({ id, feature }) => `${nameOf(id)} of ${nameOf(feature)}`)],
    ['approval requests that wait for the user', pending.map(({ code, feature, checkpoint }) =>
      `${code} for ${checkpoint} of ${nameOf(feature)}`)],
  ].filter(([, items]) => items.length);
  if (!parts.length) return null;
  return `Keep these names in the summary exactly as they are written. ${
    parts.map(([title, items]) => `UX Superpowers ${title}: ${listOf(items)}.`).join(' ')}`;
}

module.exports = { handle };
