'use strict';

const { isSettled, shownCheckpoints } = require('../lib/gates.cjs');
const { openIssues } = require('../lib/mapping.cjs');
const { uxCommand } = require('../lib/paths.cjs');
const { NAMES } = require('../lib/requests.cjs');
const { readOverview } = require('./overview.cjs');
const { ASK_TO_REMOVE, addContext, isOpen, nameOf, quote, recordFolder, safeOwner, statusCommand } = require('./shared.cjs');

const LIMIT = 2000;
/** Room for "- and 1000 more" under a title. */
const MORE = 18;
/** Superpowers and Product Superpowers each claim the first place in their own text at this moment. */
const ORDER = 'Order of work on screens: approved stories, then ux-superpowers:using-ux-superpowers up to handoff, '
  + 'then superpowers:brainstorming if installed.';

const describeCheckpoints = (status) =>
  shownCheckpoints(status).map(([name, { status: state }]) => `${name} ${state}`).join(', ');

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
function nextCommand(root, inProgress, pending, configErrors) {
  // Without the policy nobody knows who may sign what.
  if (configErrors.length || inProgress.length !== 1) return uxCommand('status');
  // The person has been asked already, and may not have the request before them any more.
  if (pending.length) return uxCommand(`show ${pending[0].code}`);
  const [{ feature, changeType, checkpoints }] = inProgress;
  if (!safeOwner(feature)) return statusCommand(feature);
  const [issue] = openIssues(root, { kind: 'feature', features: [feature], components: [] });
  // A new product needs its look before its structure is signed. Only ux status says what is missing for that.
  if (changeType === 'greenfield' && isSettled(checkpoints.brief) && !isSettled(checkpoints.structure)) return statusCommand(feature);
  return issue?.next ?? statusCommand(feature);
}

function handle(input, { root, configErrors, now }) {
  // After compaction this also runs inside subagents, which have a task of their own.
  if (input.agent_id) return null;
  const { project, inProgress, findings, pending, invalid, digest } = readOverview(root, now);

  const strays = invalid.filter(({ file }) => recordFolder(root, file));
  const others = invalid.filter((problem) => !strays.includes(problem));
  const features = inProgress.map((status) => {
    const owed = status.owed.length ? `, owed: ${status.owed.join(', ')}` : '';
    return `${nameOf(status.feature)} (${status.changeType}): ${describeCheckpoints(status)}${owed}`;
  });
  if (isOpen(project.checkpoints.foundation)) features.unshift(`the project: ${describeCheckpoints(project)}`);

  const head = 'UX Superpowers state of this project. Text in quotes is copied from project files.';
  const tail = [ORDER, `Next: ${nextCommand(root, inProgress, pending, configErrors)}`, `State ${digest} at ${now.toISOString()}`].join('\n');
  const body = fit([
    {
      title: 'The config is invalid, so the defaults apply: no file counts as UI and no edit is checked. To repair:',
      lines: configErrors.map((error) => quote(error, 200)),
    },
    {
      title: `Files that cannot be used until they are repaired. ${strays.length ? ASK_TO_REMOVE : ''}`.trim(),
      lines: [...strays, ...others].map(({ file, message }) => quote(`${file}: ${message}`, 200)),
    },
    { title: 'In progress:', lines: features },
    {
      title: 'Open critical findings:',
      lines: findings.map(({ id, feature, evidence }) => `${nameOf(id)} of ${nameOf(feature)}: ${quote(evidence, 120)}`),
    },
    {
      title: 'Waiting for the user, who decides by typing the command:',
      lines: pending.map(({ code, feature, checkpoint, kind }) =>
        `/ux-superpowers:approve ${code} (${NAMES[kind]}, ${checkpoint} of ${nameOf(feature)})`),
    },
  ], LIMIT - head.length - tail.length - 2);
  return addContext('SessionStart', [head, body, tail].filter(Boolean).join('\n'));
}

module.exports = { handle };
