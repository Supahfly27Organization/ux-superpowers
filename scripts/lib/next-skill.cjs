'use strict';

const fs = require('node:fs');
const path = require('node:path');
const catalog = require('../../references/skill-catalog.json');

const SKILLS = path.join(__dirname, '..', '..', 'skills');

/** The skill that produces the evidence of a check. The frontend review is done by an agent without one. */
const BY_CHECK = {
  'ux-critique': 'ux-critique',
  'accessibility-design': 'accessibility-review',
  'engineering-tests': 'frontend-testing',
  'ux-verification': 'ux-verification',
};

/**
 * The skill for the needs of each rule in the table of gates.cjs. Two rules stand there more than once,
 * and only the message of a need says which of them it comes from. A critical finding has no entry:
 * who can settle it depends on what it is about.
 */
const BY_RULE = {
  requirement: () => 'ux-brief',
  document: ({ message }) => (message.startsWith('There is no blueprint') ? 'ux-blueprint' : 'ux-brief'),
  requirementsReached: ({ message }) => (message.startsWith('No AC ') ? 'ux-handoff' : 'ux-blueprint'),
  statesCovered: () => 'interaction-design',
  prototype: () => 'prototype-design',
  evidence: ({ id }) => BY_CHECK[id],
  // A feature reuses the design system and designs only the components that are new.
  screensHaveComponents: (need, { changeType }) => (changeType === 'feature' ? 'prototype-design' : 'design-system'),
  component: () => 'ux-handoff',
  componentsHaveFiles: () => 'ux-handoff',
  // With an ID, the document exists and only waits for a signature.
  architecture: ({ id }) => (id ? null : 'frontend-architecture'),
};

/** The skill of the catalog that settles a need in this type of work, or null when none can. */
const skillFor = (need, { changeType }) => BY_RULE[need.rule]?.(need, { changeType }) ?? null;

/** The same, but only a skill that exists in this installation and whose module is switched on. */
function availableSkillFor(need, { changeType, modules }) {
  const skill = catalog.find(({ name }) => name === skillFor(need, { changeType }));
  const isUsable = skill && modules.includes(skill.module)
    && fs.existsSync(path.join(SKILLS, skill.module, skill.name, 'SKILL.md'));
  return isUsable ? skill.name : null;
}

module.exports = { availableSkillFor, skillFor };
