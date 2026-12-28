'use strict';

const { decideByHuman } = require('../lib/requests.cjs');
const { addContext, oneLine } = require('./shared.cjs');

/**
 * The only place that records a decision of a person. Claude Code runs it when a command is typed,
 * and Claude cannot start these commands itself.
 */
function handle(input, { root, now }) {
  const [, action] = /^ux-superpowers:(approve|reject)$/.exec(input.command_name) ?? [];
  // A subagent is never the person.
  if (!action || input.agent_id) return null;
  const [, code, reason] = /^(\S*)\s*(.*)$/s.exec(String(input.command_args ?? '').trim());
  const { message, file } = decideByHuman(root, { code, action, reason, sessionId: input.session_id, now });
  if (!file) return addContext('UserPromptExpansion', oneLine(message, 2000));
  const record = `\nRecord: ${file}`;
  return addContext('UserPromptExpansion', `${oneLine(message.replace(record, ''), 2000)}${record}`);
}

module.exports = { handle };
