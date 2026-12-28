'use strict';

const { stateProblems } = require('../gates.cjs');

/** Every screen says what it shows in each state. The checkpoint "structure" needs the same. */
const check = ({ nodes, changeType }) => stateProblems([...nodes.values()], changeType)
  .map(({ node, message }) => ({ id: node.id, file: node.file, message, severity: 'error' }));

module.exports = { rule: 'states', check };
