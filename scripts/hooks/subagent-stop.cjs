'use strict';

const { takeTurn } = require('../lib/session.cjs');

const REVIEWER = /^ux-superpowers:(?:ux-reviewer|ux-qa|frontend-reviewer)$/;
/** The last line of a result. Marks of a list, a heading or a quote before it, emphasis and a full stop change nothing. */
const VERDICT = /^\s*(?:>\s*|#{1,6}\s+|[-+*]\s+|\d+[.)]\s+)*[*_`"]*verdict[*_`]*\s*:[\s*_`]*(?:pass|fail|blocked|not-verified)[\s*_`".]*$/i;
const ASK = 'Your result does not end with a verdict. Only your next message reaches the main session, so send the complete '
  + 'result again: every finding, and what you could not check. Its last line must be "Verdict: <verdict>", where <verdict> is '
  + 'pass, fail, blocked or not-verified. If you could not check something that you need for a pass, it is not a pass.';

const isText = (value) => typeof value === 'string' && value.trim() !== '';

const endsWithVerdict = (message) => VERDICT.test(message.trim().split('\n').at(-1));

/**
 * Asks a reviewer once for a missing verdict. The turn is taken before the question: when the note
 * cannot be written, the error keeps the hook silent, so no agent can be asked again and again.
 * In auto mode the report goes through a tool, and it is not known whether this event holds it.
 */
function handle(input, { root, config }) {
  const { session_id: session, agent_id: agent, agent_type: type, permission_mode: mode, last_assistant_message: message } = input;
  if (config.enforcement === 'off' || mode === 'auto' || !REVIEWER.test(type)) return null;
  if (!isText(agent) || !isText(message) || endsWithVerdict(message)) return null;
  return takeTurn(root, session, `asked ${agent} for a verdict`) ? { decision: 'block', reason: ASK } : null;
}

module.exports = { endsWithVerdict, handle };
