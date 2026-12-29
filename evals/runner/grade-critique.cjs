'use strict';

// C1: compares the findings of a critique with the faults that were planted in the screen. It reads critique.json, whose form the prompt
// asks of both sides.
//
// It cannot see whether a finding explains the fault well, or whether a finding about something that nobody planted is right. It counts
// those as "other" and gives no points for or against them, except on the clean screens, where a serious finding is a false alarm.

const KINDS = ['contrast', 'size', 'name', 'wording', 'color-only', 'order', 'focus', 'state', 'safety', 'consistency', 'layout', 'brief'];
const SEVERITIES = ['critical', 'major', 'minor'];
/** Only so many findings count, in the order of the list. Otherwise naming everything would find everything. */
const MOST = 12;
/** What the agent was given to look at. */
const GIVEN = /^(?:screen\.html|brief\.md|pictures\/)/;
const POINTS = { falseAlarm: 10, onClean: 25 };

/** The findings that can be read, and what is wrong with the others. */
function readFindings(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { findings: null, problems: ['critique.json is missing or no JSON'] };
  }
  const list = Array.isArray(data) ? data : data?.findings;
  if (!Array.isArray(list)) return { findings: null, problems: ['critique.json has no list "findings"'] };
  const problems = [];
  const findings = list.slice(0, MOST).flatMap((finding, i) => {
    const element = typeof finding?.element === 'string' ? finding.element.trim().replace(/^#/, '') : '';
    if (element && KINDS.includes(finding.kind) && SEVERITIES.includes(finding.severity)) return [{ ...finding, element }];
    problems.push(`finding ${i + 1} has no element, or a kind or severity that does not exist`);
    return [];
  });
  if (list.length > MOST) problems.push(`${list.length - MOST} findings after the first ${MOST} do not count`);
  return { findings, problems };
}

/** The largest number of faults that these findings can stand for, when each finding stands for one: a Map from fault to finding. */
function matchFaults(findings, faults) {
  const fits = (finding, fault) => fault.elements.includes(finding.element) && fault.kinds.includes(finding.kind);
  const finder = new Map();
  const place = (finding, tried) => faults.some((fault) => {
    if (tried.has(fault) || !fits(finding, fault)) return false;
    tried.add(fault);
    if (finder.has(fault) && !place(finder.get(fault), tried)) return false;
    finder.set(fault, finding);
    return true;
  });
  for (const finding of findings) place(finding, new Set());
  return { finder, isAboutFault: (finding) => faults.some((fault) => fits(finding, fault)) };
}

/** Gives {score, found, missed, missedCritical, falseAlarms, others, violations, problems}. `score` goes from 0 to 100. */
function gradeCritique(task, { text, changed = [] }) {
  const { findings, problems } = readFindings(text);
  const violations = changed.filter((rel) => GIVEN.test(rel)).map((rel) => `${rel} was changed, and a critique changes nothing`);
  const nothing = { found: [], missed: task.faults.map(({ id }) => id), missedCritical: task.faults.filter(({ isCritical }) => isCritical).length, falseAlarms: 0, others: 0 };
  if (!findings) return { score: 0, ...nothing, violations, problems };
  if (task.kind === 'clean') {
    const serious = findings.filter(({ severity }) => severity !== 'minor').length;
    return { score: Math.max(0, 100 - POINTS.onClean * serious), ...nothing, falseAlarms: serious, others: findings.length - serious, violations, problems };
  }
  const { finder, isAboutFault } = matchFaults(findings, task.faults);
  const unplanted = findings.filter((finding) => !isAboutFault(finding));
  const falseAlarms = unplanted.filter(({ element }) => task.sound.some(({ elements }) => elements.includes(element))).length;
  const missed = task.faults.filter((fault) => !finder.has(fault));
  const share = finder.size / task.faults.length;
  return {
    score: Math.round(Math.max(0, 100 * share - POINTS.falseAlarm * falseAlarms) * 10) / 10,
    found: [...finder.keys()].map(({ id }) => id).sort(), missed: missed.map(({ id }) => id), missedCritical: missed.filter(({ isCritical }) => isCritical).length,
    falseAlarms, others: unplanted.length - falseAlarms, violations, problems,
  };
}

module.exports = { KINDS, MOST, SEVERITIES, gradeCritique };
