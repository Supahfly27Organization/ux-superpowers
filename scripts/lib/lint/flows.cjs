'use strict';

const { DESIGNED } = require('../gates.cjs');
const { STEP_KINDS } = require('../render.cjs');
const { cleanText } = require('../text.cjs');

const MAX_NAMES = 5;
const HOW = `Write each step as an object with "id", "kind" (${STEP_KINDS.join(', ')}), "text" and "next", the list of the IDs of the steps `
  + 'that can follow. Add "screen" with the ID of its screen. Then this rule can find dead ends';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && cleanText(value) !== '';
const quote = (id) => `"${cleanText(id, 40)}"`;
const quoteAll = (ids) => ids.slice(0, MAX_NAMES).map(quote).join(', ') + (ids.length > MAX_NAMES ? ` and ${ids.length - MAX_NAMES} more` : '');

/** Everything that can be reached from these IDs, with them. `arrows` maps an ID to the IDs that follow. */
function reach(ids, arrows) {
  const found = new Set(ids);
  // A Set gives also what is added while it is read.
  for (const id of found) for (const next of arrows.get(id) ?? []) found.add(next);
  return found;
}

/** The same arrows in the other direction. */
function reverse(arrows) {
  const back = new Map();
  for (const [id, list] of arrows) {
    for (const next of list) {
      if (back.has(next)) back.get(next).push(id);
      else back.set(next, [id]);
    }
  }
  return back;
}

/** What is wrong with one step by itself. An end needs no `next`. */
function explainStep({ kind, text, screen, next }, nodes) {
  const problems = [];
  if (!STEP_KINDS.includes(kind)) problems.push(`needs a "kind": ${STEP_KINDS.join(', ')}`);
  if (!isText(text)) problems.push('needs a "text" that says what happens');
  const isList = Array.isArray(next) && next.every(isText);
  if (kind === 'end' && Array.isArray(next) && next.length) problems.push('is an end, but "next" names more: empty "next", or give the step another kind');
  else if (!isList && !(kind === 'end' && next === undefined)) problems.push('needs "next", a list of the IDs of the steps that can follow');
  if (screen !== undefined && nodes.get(screen)?.kind !== 'SCR') {
    problems.push(`names a "screen" that is no SCR node: ${isText(screen) ? cleanText(screen, 80) : 'it is not a text'}. Use the ID of a screen`);
  }
  return problems;
}

/** What is wrong with the way through the steps, as [severity, message]. */
function wayProblems(steps, arrows, broken) {
  const ofKind = (kind) => [...steps.values()].filter((step) => step.kind === kind).map(({ id }) => id);
  const [starts, ends, failures] = ['start', 'end', 'failure'].map(ofKind);
  const problems = [];
  const error = (message) => problems.push(['error', message]);

  if (!ends.length) error('has no step of the kind "end": say where the person is done');
  for (const id of ofKind('decision')) {
    if (!broken.has(id) && new Set(arrows.get(id)).size === 1) {
      problems.push(['note', `Step ${quote(id)} is a decision with one way only: add the other, or make it an action`]);
    }
  }
  const isDead = (id) => !broken.has(id) && !arrows.get(id).length && steps.get(id).kind !== 'end';
  const dead = [...steps.keys()].filter(isDead);
  for (const id of dead) {
    if (steps.get(id).kind !== 'failure') error(`Step ${quote(id)} leads nowhere: name what follows in "next", or make it an "end"`);
  }
  if (ends.length) {
    const back = reach([...ends, ...dead, ...broken], reverse(arrows));
    const lost = [...steps.keys()].filter((id) => !back.has(id));
    if (lost.length) error(`From ${quoteAll(lost)} there is no end, only a circle: add the way out`);
  }
  if (!starts.length) {
    error('has no step of the kind "start": say where the person begins');
    return problems;
  }

  const reached = reach(starts, arrows);
  for (const id of steps.keys()) {
    if (!reached.has(id)) error(`Step ${quote(id)} cannot be reached from the start: name it in the "next" of the step before it, or remove it`);
  }
  // The way back leads to a step that the person also meets without a failure. Only ending is no way back.
  const usual = reach(starts, new Map([...arrows].map(([id, list]) => [id, list.filter((next) => steps.get(next).kind !== 'failure')])));
  const returns = reach([...usual].filter((id) => !['end', 'failure'].includes(steps.get(id).kind)), reverse(arrows));
  for (const id of failures) {
    if (!returns.has(id) && !broken.has(id)) {
      error(`Step ${quote(id)} is a failure with no way back: lead it to a step of the usual way, such as trying again or choosing something else`);
    }
  }
  return problems;
}

/** What is wrong with the steps of a flow, as [severity, message]. */
function judge(list, nodes) {
  if (list === undefined || (Array.isArray(list) && !list.length)) return [['note', `has no steps. ${HOW}`]];
  if (!Array.isArray(list)) return [['error', `needs a list as "steps". ${HOW}`]];
  const isPlain = (step) => typeof step === 'string';
  const problems = list.some(isPlain) ? [['note', `has steps that are plain texts. ${HOW}`]] : [];
  const steps = new Map();
  const doubles = new Set();
  /** Steps with a problem in `next`. They are not called dead ends as well. */
  const broken = new Set();
  list.forEach((step, i) => {
    if (isPlain(step)) return;
    if (!isObject(step) || !isText(step.id)) {
      problems.push(['error', `Step ${i + 1} has no "id". ${HOW}`]);
    } else if (steps.has(step.id)) {
      doubles.add(step.id);
    } else {
      steps.set(step.id, step);
      problems.push(...explainStep(step, nodes).map((message) => ['error', `Step ${quote(step.id)} ${message}`]));
    }
  });
  for (const id of doubles) problems.push(['error', `The ID ${quote(id)} is there more than once: give each step its own`]);

  const arrows = new Map([...steps].map(([id, { kind, next }]) => {
    if (kind === 'end') return [id, []];
    const named = Array.isArray(next) ? next.filter(isText) : [];
    const unknown = named.filter((one) => !steps.has(one));
    if (unknown.length) problems.push(['error', `Step ${quote(id)} leads to ${quoteAll(unknown)}, which is no step of this flow`]);
    if (unknown.length || (next !== undefined && (!Array.isArray(next) || named.length < next.length))) broken.add(id);
    return [id, named.filter((one) => steps.has(one))];
  }));
  return steps.size ? [...problems, ...wayProblems(steps, arrows, broken)] : problems;
}

/** Every step of a flow can be reached, leads on, and a failure has a way back. */
function check({ changeType, nodes }) {
  if (![...DESIGNED, 'unknown'].includes(changeType)) return [];
  return [...nodes.values()].filter(({ kind, scope }) => kind === 'FLOW' && scope === 'feature')
    .flatMap(({ id, file, data }) => judge(data.steps, nodes).map(([severity, message]) => ({ id, file, message, severity })));
}

module.exports = { rule: 'flows', check };
