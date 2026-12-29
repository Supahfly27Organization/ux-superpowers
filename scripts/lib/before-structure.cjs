'use strict';

const { ARCHITECTURE_FILE, hashProjectFile } = require('./artifacts.cjs');
const { isSettled } = require('./gates.cjs');
const { usableSkill } = require('./next-skill.cjs');

const SYSTEM_PAGE = 'docs/ux-superpowers/project/system.html';

/**
 * What a new product needs before its structure is signed, as {text, skill}, or null. The look is tried on the drafted screens, before
 * their wireframes fix an arrangement, and `foundation` with the look, the system and the architecture is signed first, because the
 * screens use its components.
 * A foundation that was signed without the page of its system stays signed, so nobody is asked for the page then.
 */
function beforeStructure({ root, project, config: { modules } }) {
  const has = (pattern) => Object.keys(project.nodes).some((id) => pattern.test(id));
  const hasSystem = has(/^(?:TOK|CMP)-/);
  const hasPage = isSettled(project.checkpoints.foundation) || hashProjectFile(root, SYSTEM_PAGE) !== null;
  const steps = [
    { isMissing: !hasSystem && !has(/^DOC-personality-/), skill: 'visual-design', text: 'choose the look on the hardest of these screens, or with a brand that exists write down its tokens (skill design-system)' },
    { isMissing: !hasSystem, skill: 'design-system', text: 'once personality.md names the choice of the person, write down the tokens and components of that look' },
    { isMissing: !hasPage, skill: 'design-system', text: 'make project/system.html, the page that shows all tokens and components' },
    { isMissing: !has(/^DOC-frontend-architecture-/), skill: 'frontend-architecture', text: `write project/${ARCHITECTURE_FILE}` },
  ];
  const step = steps.find(({ isMissing, skill }) => isMissing && usableSkill(skill, modules));
  return step ? { text: `${step.text}, before anybody signs the structure`, skill: step.skill } : null;
}

module.exports = { beforeStructure };
