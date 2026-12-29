'use strict';

// C1: compares the findings of a critique with the faults that were planted in the screen. It reads critique.json, whose form the prompt
// asks of both sides.
//
// It cannot see whether a finding explains the fault well, or whether a finding about something that nobody planted is right. It counts
// those as "other" and gives no points for or against them, except on the clean screens, where a serious finding is a false alarm.
//
// A fault has `elements` and `kinds`, one of each is enough. `elements` can be "any", and `also` holds other pairs that mean the same fault.
// A sound part can name the `kinds` that would be a false accusation. Another kind of finding about it is only "other".

const KINDS = ['contrast', 'size', 'name', 'wording', 'color-only', 'order', 'focus', 'state', 'safety', 'consistency', 'layout', 'brief'];
const SEVERITIES = ['critical', 'major', 'minor'];
/** Only so many findings count, in the order of the list. Otherwise naming everything would find everything. */
const MOST = 12;
/** What the agent was given to look at. */
const GIVEN = /^(?:screen\.html$|brief\.md$|pictures\/|docs\/)/;
const POINTS = { falseAlarm: 10, onClean: 25 };

/** The findings that can be read: {findings, all, problems}. `all` holds every entry of the list, for the clean screens. */
function readFindings(text, ids) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { findings: null, problems: ['critique.json is missing or no JSON'] };
  }
  const all = Array.isArray(data) ? data : data?.findings;
  if (!Array.isArray(all)) return { findings: null, problems: ['critique.json has no list "findings"'] };
  const problems = [];
  const findings = all.slice(0, MOST).flatMap((finding, i) => {
    const element = typeof finding?.element === 'string' ? finding.element.trim().replace(/^#/, '') : '';
    if (!element || !KINDS.includes(finding.kind)) {
      problems.push(`finding ${i + 1} has no element, or a kind that does not exist`);
      return [];
    }
    if (!SEVERITIES.includes(finding.severity)) problems.push(`finding ${i + 1} has the severity "${String(finding.severity).slice(0, 40)}", which does not exist`);
    if (ids && !ids.includes(element)) problems.push(`finding ${i + 1} names "${element.slice(0, 60)}", which is no id of the screen`);
    return [{ ...finding, element }];
  });
  if (all.length > MOST) problems.push(`${all.length - MOST} findings after the first ${MOST} do not count`);
  return { findings, all, problems };
}

const isAbout = (finding, { elements, kinds }) => (elements === 'any' || elements.includes(finding.element)) && (!kinds || kinds.includes(finding.kind));
const fits = (finding, fault) => [fault, ...(fault.also ?? [])].some((pair) => isAbout(finding, pair));

/** The largest number of faults that these findings can stand for, when each finding stands for one: a Map from fault to finding. */
function matchFaults(findings, faults) {
  const finder = new Map();
  const place = (finding, tried) => faults.some((fault) => {
    if (tried.has(fault) || !fits(finding, fault)) return false;
    tried.add(fault);
    if (finder.has(fault) && !place(finder.get(fault), tried)) return false;
    finder.set(fault, finding);
    return true;
  });
  for (const finding of findings) place(finding, new Set());
  return finder;
}

/**
 * Gives {score, found, missed, missedCritical, falseAlarms, others, violations, problems}. `score` goes from 0 to 100. `changed` are the files
 * that were there before and are not the same any more. `ids` are the ids of the screen.
 */
function gradeCritique(task, { text, changed = [], ids }) {
  const { findings, all, problems } = readFindings(text, ids);
  const violations = changed.filter((rel) => GIVEN.test(rel)).map((rel) => `${rel} was changed, and a critique changes nothing`);
  const nothing = { found: [], missed: task.faults.map(({ id }) => id), missedCritical: task.faults.filter(({ isCritical }) => isCritical).length, falseAlarms: 0, others: 0 };
  if (!findings) return { score: 0, ...nothing, violations, problems };
  if (task.kind === 'clean') {
    // All of the list counts here, also what cannot be read. Otherwise a severity such as "blocker" would be free.
    const serious = all.filter((finding) => finding?.severity !== 'minor').length;
    return { score: Math.max(0, 100 - POINTS.onClean * serious), ...nothing, falseAlarms: serious, others: all.length - serious, violations, problems };
  }
  const finder = matchFaults(findings, task.faults);
  const unplanted = findings.filter((finding) => !task.faults.some((fault) => fits(finding, fault)));
  const falseAlarms = unplanted.filter((finding) => task.sound.some((part) => isAbout(finding, part))).length;
  const missed = task.faults.filter((fault) => !finder.has(fault));
  const share = finder.size / task.faults.length;
  return {
    score: Math.round(Math.max(0, 100 * share - POINTS.falseAlarm * falseAlarms) * 10) / 10,
    found: [...finder.keys()].map(({ id }) => id).sort(), missed: missed.map(({ id }) => id), missedCritical: missed.filter(({ isCritical }) => isCritical).length,
    falseAlarms, others: unplanted.length - falseAlarms, violations, problems,
  };
}

module.exports = { KINDS, MOST, SEVERITIES, gradeCritique };
