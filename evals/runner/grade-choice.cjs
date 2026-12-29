'use strict';

// Does Claude find the right skill? Reads the one name that the answer gives. An answer with several names is no choice, so it counts as
// a wrong one. It cannot see what Claude does in a real session, where the list of skills is longer, cut, and hooks give hints.

/** The skill that a message names, null for "none", or undefined when it names nothing or more than one. */
function readChoice(message, names) {
  const lines = message.split('\n').map((line) => line.trim()).filter((line) => line && !/^guides read:/i.test(line));
  const text = lines.join(' ').replace(/ux-superpowers:/g, '');
  const found = names.filter((name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(text));
  if (found.length === 1) return found[0];
  return !found.length && /^\W*none\b/i.test(text) ? null : undefined;
}

/** `own` are the skills of the plugin, `names` all that were offered. */
function gradeChoice({ kind, expect }, message, { own, names }) {
  const choice = readChoice(message, names);
  const isOwn = own.includes(choice);
  const isRight = kind === 'wanted' ? expect.includes(choice) : choice !== undefined && !isOwn;
  return { choice: choice === undefined ? 'unclear' : choice ?? 'none', isOwn, isRight };
}

module.exports = { gradeChoice, readChoice };
