'use strict';

const { cleanText } = require('./text.cjs');

/** Every screen says something about each of these. */
const STATES = [
  'default', 'loading', 'empty', 'error', 'success', 'disabled', 'permission-denied', 'offline', 'partial-data',
  'destructive-action',
];
const HOW = 'Write what the screen shows there or, if that cannot happen, { "notApplicable": "<reason>" }';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && cleanText(value) !== '';
const isReason = (value) => isObject(value) && Object.keys(value).length === 1 && isText(value.notApplicable);

/** What is wrong with the `states` of a screen, to follow its name, or null. */
function explainStates(states) {
  if (!isObject(states)) return `has no "states", an object with ${STATES.join(', ')}. ${HOW}`;
  const missing = STATES.filter((name) => !Object.hasOwn(states, name));
  const empty = STATES.filter((name) => Object.hasOwn(states, name) && !isText(states[name]) && !isReason(states[name]));
  const unknown = Object.keys(states).filter((name) => !STATES.includes(name));
  const parts = [];
  if (missing.length) parts.push(`does not mention these states: ${missing.join(', ')}`);
  if (empty.length) parts.push(`has neither a text nor a reason for these states: ${empty.join(', ')}`);
  const sentences = parts.length ? [parts.join('; '), HOW] : [];
  if (unknown.length) {
    const names = unknown.map((name) => JSON.stringify(cleanText(name, 40))).join(', ');
    sentences.push(`${parts.length ? 'It ' : ''}has states with unknown names: ${names}. Use only ${STATES.join(', ')}`);
  }
  return sentences.join('. ') || null;
}

/** Whether nobody builds the screen now: it says so itself, or every requirement that it serves does. */
function isOutOfScope(screen, nodes) {
  if (screen.data.outOfScope === true) return true;
  const found = new Set(screen.deps);
  // A Set gives also what is added while it is read.
  for (const id of found) if (['FLOW', 'US'].includes(nodes.get(id)?.kind)) for (const dep of nodes.get(id).deps) found.add(dep);
  const requirements = [...found].map((id) => nodes.get(id)).filter((node) => node?.kind === 'REQ');
  return requirements.length > 0 && requirements.every(({ data }) => data.outOfScope === true);
}

module.exports = { STATES, explainStates, isObject, isOutOfScope, isReason, isText };
