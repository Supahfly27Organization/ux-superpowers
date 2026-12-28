'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { decideByHuman, pendingRequests } = require('../lib/requests.cjs');
const { isBlank } = require('../lib/support.cjs');
const { addContext, quote } = require('./shared.cjs');

const answer = (text) => addContext('UserPromptExpansion', text);
const refuse = (why) => answer(`Nothing was recorded. ${why}`);

/** True when the reason holds a second decision, as when two commands were pasted together. */
function holdsAnotherDecision(root, reason, now) {
  if (/\/ux-superpowers:(?:approve|reject)\s+[a-z2-7]{6}(?![\w-])/i.test(reason)) return true;
  const first = reason.split(/\s/, 1)[0].toLowerCase();
  return pendingRequests(root, { now }).some(({ code }) => code === first);
}

/** The reason in the record, or nothing. The decision stands, so a failure here must not hide it. */
function storedReason(root, file) {
  try {
    const { reason } = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    return isBlank(reason) ? [] : [`Reason on record: ${quote(reason)}`];
  } catch {
    return [];
  }
}

function decide(input, action, { root, now }) {
  if (input.expansion_type === 'mcp_prompt' || input.command_source === 'mcp') {
    return refuse('This command came from an MCP server, and only a command that a person types counts.');
  }
  if (!root) {
    return refuse(`There is no UX Superpowers project in ${quote(input.cwd)} or above it. `
      + 'Start Claude in the project folder and type the command there.');
  }

  const [, code, reason] = /^(\S*)\s*(.*)$/s.exec(String(input.command_args ?? '').trim());
  if (holdsAnotherDecision(root, reason, now)) {
    return refuse('This holds more than one decision, and it is not clear what the second one is about. '
      + `Type them one at a time, each as a message of its own: /ux-superpowers:${action} <code>`);
  }
  const { message, file } = decideByHuman(root, { code, action, reason, sessionId: input.session_id, now });
  // The message can repeat reasons and findings from project files.
  if (!file) return answer(`The answer to this command: ${quote(message, 2000)}`);
  const record = `\nRecord: ${file}`;
  const text = message.replace(record, '');
  const end = text.lastIndexOf(' Details: '); // Ends every message, so the last one is ours.
  const [outcome, details] = end < 0 ? [text, ''] : [text.slice(0, end), text.slice(end + 1)];
  return answer([`Recorded: ${quote(outcome, 2000)}`, ...storedReason(root, file), details].filter(Boolean).join('\n') + record);
}

/**
 * The only place that records a decision of a person. Claude Code runs it when a command is typed,
 * and Claude cannot start these commands itself. Every typed command gets an answer.
 */
function handle(input, context) {
  const [, action] = /^ux-superpowers:(approve|reject)$/.exec(input.command_name) ?? [];
  // A subagent is never the person.
  if (!action || input.agent_id) return null;
  try {
    return decide(input, action, context);
  } catch (error) {
    // decideByHuman never throws, so this happened before it.
    return refuse(`The command could not be checked: ${quote(error.message)}`);
  }
}

module.exports = { handle };
