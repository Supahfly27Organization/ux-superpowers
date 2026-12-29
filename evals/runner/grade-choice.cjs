'use strict';

// Does Claude find the right skill? Reads the one name that the answer gives. An answer with several names is no choice. For a request that
// needs a skill it counts as a wrong one, and for the others it counts as a skill of ours as soon as one of ours is among them.
//
// It cannot see what Claude does in a real session, where the list of skills is longer, cut, and hooks give hints.

/** The names that a message holds. */
const namesIn = (message, names) => names.filter((name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(message.replace(/ux-superpowers:/g, '')));

/** The skill that a message chooses, null for "none", or undefined when it names nothing or more than one. */
function readChoice(message, names) {
  const found = namesIn(message, names);
  if (found.length === 1) return found[0];
  return !found.length && /^\W*none\b/i.test(message.trim()) ? null : undefined;
}

/** `own` are the skills of the plugin, `names` all that were offered. */
function gradeChoice({ kind, expect }, message, { own, names }) {
  const choice = readChoice(message, names);
  const isOwn = kind === 'wanted' ? own.includes(choice) : namesIn(message, own).length > 0;
  const isRight = kind === 'wanted' ? expect.includes(choice) : choice !== undefined && !isOwn;
  return { choice: choice === undefined ? 'unclear' : choice ?? 'none', isOwn, isRight };
}

module.exports = { gradeChoice, readChoice };
