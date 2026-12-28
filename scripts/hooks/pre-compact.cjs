'use strict';

const { readOverview } = require('./overview.cjs');
const { listOf, oneLine } = require('./shared.cjs');

/** Plain text: Claude Code adds it to the request for the summary, and drops JSON here. */
function handle(input, { root, now }) {
  const { inProgress, findings, pending } = readOverview(root, now);
  const parts = [
    ['features in progress', inProgress.map(({ feature }) => oneLine(feature, 80))],
    ['open critical findings', findings.map(({ id, feature }) => `${id} of ${oneLine(feature, 80)}`)],
    ['approval requests that wait for the user', pending.map(({ code, feature, checkpoint }) =>
      `${code} for ${checkpoint} of ${oneLine(feature, 80)}`)],
  ].filter(([, items]) => items.length);
  if (!parts.length) return null;
  return `Keep these names in the summary exactly as they are written. ${
    parts.map(([title, items]) => `UX Superpowers ${title}: ${listOf(items)}.`).join(' ')}`;
}

module.exports = { handle };
