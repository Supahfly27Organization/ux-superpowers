'use strict';

const { DESIGNED, isSettled, judgedType } = require('./gates.cjs');
const { usableSkill } = require('./next-skill.cjs');
const { isOutOfScope } = require('./screen-states.cjs');

/**
 * What a skill writes although no checkpoint asks for it, in the order of the work. `before` is the checkpoint that signs it, and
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
    before: 'structure', skill: 'wireframe-design', what: 'WIRE: what stands where on each screen, in grey',
    isMissing: (screens, nodes) => screens.some(({ id }) => !nodes.some(({ kind, deps }) => kind === 'WIRE' && deps.includes(id))),
  },
  {
    before: 'design', skill: 'ux-writing', what: 'COPY: the texts of each screen',
    isMissing: (screens, nodes) => screens.some(({ id }) => !nodes.some(({ kind, deps }) => kind === 'COPY' && deps.includes(id))),
  },
];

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
  return PARTS.filter(({ before, skill, isMissing }) => before === open && usableSkill(skill, modules) && isMissing(screens, own))
    .map(({ what, skill }) => ({ what, skill }));
}

module.exports = { findUnwritten };
