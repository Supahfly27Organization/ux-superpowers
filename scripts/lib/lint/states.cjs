'use strict';

const { stateProblems } = require('../gates.cjs');

const rule = 'states';

/** Every screen says what it shows in each state. The checkpoint "structure" needs the same. */
const check = ({ nodes, changeType }) => stateProblems([...nodes.values()], changeType)
  .map(({ node, message }) => ({ rule, id: node.id, file: node.file, message, severity: 'error' }));

module.exports = { rule, check };
