'use strict';

const { openIssues } = require('../lib/mapping.cjs');
const { uxCommand } = require('../lib/paths.cjs');
const { NAMES } = require('../lib/requests.cjs');
const { readOverview } = require('./overview.cjs');
const { addContext, isOpen, oneLine, quote } = require('./shared.cjs');

const LIMIT = 2000;
/** Room for "- and 1000 more" under a title. */
const MORE = 18;

const describeCheckpoints = ({ checkpoints }) =>
  Object.entries(checkpoints).map(([name, { status }]) => `${name} ${status}`).join(', ');

/**
 * The sections as text of at most `room` characters. They take turns, line by line, so that a long
 * one leaves room for the others.
 */
function fit(sections, room) {
  const used = sections.filter(({ lines }) => lines.length).map((section) => ({ ...section, shown: [] }));
  let left = room - used.reduce((sum, { title }) => sum + title.length + 1 + MORE, 0);
  for (let i = 0; used.some(({ lines }) => i < lines.length); i += 1) {
    for (const { lines, shown } of used) {
      const cost = (lines[i]?.length ?? 0) + 3;
      // After a gap the rest stays out, or the order would be lost.
      if (i >= lines.length || shown.length < i || cost > left) continue;
      shown.push(lines[i]);
      left -= cost;
    }
  }
  return used.flatMap(({ title, lines, shown }) => {
    const more = lines.length - shown.length;
    return [title, ...shown.map((line) => `- ${line}`), ...(more ? [`- and ${more} more`] : [])];
  }).join('\n');
}

/** The command that helps most: that of the only feature in progress, else the overview of all. */
function nextCommand(root, inProgress, pending) {
  if (inProgress.length !== 1) return uxCommand('status');
  const [{ feature }] = inProgress;
  // The person has been asked already.
  if (pending.length) return uxCommand(`status ${feature}`);
  const [issue] = openIssues(root, { kind: 'feature', features: [feature], components: [] });
  return issue?.next ?? uxCommand(`status ${feature}`);
}

function handle(input, { root, configErrors, now }) {
  // After compaction this also runs inside subagents, which have a task of their own.
  if (input.agent_id) return null;
  const { project, inProgress, findings, pending, invalid, digest } = readOverview(root, now);

  const features = inProgress.map((status) => {
    const owed = status.owed.length ? `, owed: ${status.owed.join(', ')}` : '';
    return oneLine(`${status.feature} (${status.changeType}): ${describeCheckpoints(status)}${owed}`, 240);
  });
  if (isOpen(project.checkpoints.foundation)) features.unshift(`the project: ${describeCheckpoints(project)}`);

  const head = 'UX Superpowers state of this project. Text in quotes is copied from project files.';
  const tail = [`Next: ${oneLine(nextCommand(root, inProgress, pending), 600)}`, `State ${digest} at ${now.toISOString()}`].join('\n');
  const body = fit([
    {
      title: 'The config is invalid, so the defaults apply: no file counts as UI and no edit is checked. To repair:',
      lines: configErrors.map((error) => quote(error, 200)),
    },
    { title: 'Files that cannot be used until they are repaired:', lines: invalid.map((text) => quote(text, 200)) },
    { title: 'In progress:', lines: features },
    {
      title: 'Open critical findings:',
      lines: findings.map(({ id, feature, evidence }) => `${id} of ${oneLine(feature, 80)}: ${quote(evidence, 120)}`),
    },
    {
      title: 'Waiting for the user, who decides by typing the command:',
      lines: pending.map(({ code, feature, checkpoint, kind }) =>
        `/ux-superpowers:approve ${code} (${NAMES[kind]}, ${checkpoint} of ${oneLine(feature, 80)})`),
    },
  ], LIMIT - head.length - tail.length - 2);
  return addContext('SessionStart', [head, body, tail].filter(Boolean).join('\n'));
}

module.exports = { handle };
