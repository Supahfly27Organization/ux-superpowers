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

const BY_DOCUMENT = { brief: 'ux-brief', blueprint: 'ux-blueprint' };

/**
 * The skill for the needs of each check in the table of gates.cjs. A critical finding has no entry:
 * who can settle it depends on what it is about.
 */
const BY_RULE = {
  requirement: () => 'ux-brief',
  document: ({ rule }) => BY_DOCUMENT[rule.kind],
  requirementsReached: ({ rule }) => (rule.by.includes('AC') ? 'ux-handoff' : 'ux-blueprint'),
  statesCovered: () => 'interaction-design',
  prototype: () => 'prototype-design',
  // The tests come after the code. `isUnbuilt` says that files of the components do not exist yet.
  evidence: ({ rule }, { isUnbuilt }) => (isUnbuilt && rule.name === 'engineering-tests' ? 'design-to-code' : BY_CHECK[rule.name]),
  // A feature reuses the design system and designs only the components that are new.
  screensHaveComponents: (need, { changeType }) => (changeType === 'feature' ? 'prototype-design' : 'design-system'),
  component: () => 'ux-handoff',
  componentsHaveFiles: () => 'ux-handoff',
  // With an ID, the document exists and only waits for a signature.
  architecture: ({ id }) => (id ? null : 'frontend-architecture'),
};

/** The skill of the catalog that settles a need in this type of work, or null when none can. */
const skillFor = (need, { changeType, isUnbuilt = false }) => BY_RULE[need.rule?.check]?.(need, { changeType, isUnbuilt }) ?? null;

/** The name of the skill, if it exists in this installation and its module is switched on. Otherwise null. */
function usableSkill(wanted, modules) {
  const skill = catalog.find(({ name }) => name === wanted);
  const isUsable = skill && modules.includes(skill.module)
    && fs.existsSync(path.join(SKILLS, skill.module, skill.name, 'SKILL.md'));
  return isUsable ? skill.name : null;
}

/** The same as skillFor, but only a skill that can be used here. */
const availableSkillFor = (need, { changeType, isUnbuilt, modules }) => usableSkill(skillFor(need, { changeType, isUnbuilt }), modules);

module.exports = { availableSkillFor, skillFor, usableSkill };
