'use strict';

const { DESIGNED, isSettled, judgedType } = require('./gates.cjs');
const { usableSkill } = require('./next-skill.cjs');
const { isOutOfScope } = require('./screen-states.cjs');

/**
 * What a skill writes although no checkpoint asks for it, in the order of the work. `before` is the checkpoint that signs it, or
 * `isDrafted` says that a new product writes a first version earlier, before its structure is signed: its look is chosen by then, so
 * the texts get its voice at once, and the later step only completes and corrects them.
 * `isArranged` says that it draws where things stand, which a new product settles with its look.
 * `isMissing` gets the screens in scope and the nodes of the feature.
 */
const PARTS = [
  {
    before: 'structure', skill: 'information-architecture', what: 'NAV: the menu, and the way to each screen',
    isMissing: (screens, nodes) => screens.length > 1 && !nodes.some(({ kind }) => kind === 'NAV'),
  },
  {
    before: 'structure', skill: 'user-flow-design', what: 'FLOW: the steps to the goal, and what can fail',
    isMissing: (screens, nodes) => !nodes.some(({ kind }) => kind === 'FLOW'),
  },
  {
    before: 'structure', skill: 'interaction-design', what: 'the "behavior" of screens: focus, keyboard, feedback, undo, windows',
    isMissing: (screens) => screens.some(({ data }) => data.behavior === undefined),
  },
  {
    before: 'structure', isArranged: true, skill: 'wireframe-design', what: 'WIRE: what stands where on each screen, in grey',
    isMissing: (screens, nodes) => screens.some(({ id }) => !nodes.some(({ kind, deps }) => kind === 'WIRE' && deps.includes(id))),
  },
  {
    before: 'design', isDrafted: true, skill: 'ux-writing', what: 'COPY: the texts of each screen',
    isMissing: (screens, nodes) => screens.some(({ id }) => !nodes.some(({ kind, deps }) => kind === 'COPY' && deps.includes(id))),
  },
];

// Nobody can see here whether a brand exists as a document, so the sentence names that case too.
const AFTER_LOOK = 'Draw it after the look is chosen, in the arrangement of that choice, or at once if a brand exists';

/**
 * Whether the project has a look: shared tokens or components. The file of its personality does not count, because it is written
 * before anybody has chosen.
 */
const hasLook = (nodes) => [...nodes.values()].some(({ id, scope }) => scope === 'project' && /^(?:TOK|CMP)-/.test(id));

/**
 * What nobody has written for the checkpoint that is next, as [{what, skill}]. It is only said, so that nobody leaves it out without
 * noticing. Before there is a screen, or once the checkpoint has passed, there is nothing to say.
 */
function findUnwritten({ changeType, checkpoints }, nodes, modules) {
  const open = Object.keys(checkpoints).find((name) => !isSettled(checkpoints[name]));
  if (!DESIGNED.includes(judgedType(changeType))) return [];
  const own = [...nodes.values()].filter(({ scope }) => scope === 'feature');
  const screens = own.filter((node) => node.kind === 'SCR' && !isOutOfScope(node, nodes));
  if (!screens.length) return [];
  const isNext = ({ before, isDrafted }) => before === open || (isDrafted && changeType === 'greenfield' && open === 'structure');
  // A new product chooses its look before anybody fixes the arrangement.
  const waitsForLook = changeType === 'greenfield' && open === 'structure' && !hasLook(nodes);
  return PARTS.filter(isNext).filter(({ skill, isMissing }) => usableSkill(skill, modules) && isMissing(screens, own))
    .map(({ what, skill, isArranged }) => ({ what: isArranged && waitsForLook ? `${what}. ${AFTER_LOOK}` : what, skill }));
}

module.exports = { findUnwritten };
