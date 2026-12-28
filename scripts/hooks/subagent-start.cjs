'use strict';

const { appendEvent } = require('../lib/events.cjs');

/**
 * Logs that an agent exists, so that `ux evidence` can tell a reviewer who only reads from an invented
 * name. Without a subject and nodes the event makes nobody an author.
 */
function handle({ agent_id: agent, agent_type: agentType }, { root }) {
  if (typeof agent !== 'string' || !agent.trim()) return null;
  appendEvent(root, { type: 'agent.started', actor: { type: 'agent', id: agent }, data: { agentType } });
  return null;
}

module.exports = { handle };
