'use strict';

const { featureSlugs } = require('../lib/artifacts.cjs');
const { uxCommand } = require('../lib/paths.cjs');
const { pendingRequests } = require('../lib/requests.cjs');
const { hasNote, isFirst, takeTurn } = require('../lib/session.cjs');
const { describeUnverified, unverified } = require('./shared.cjs');

// These recognize plain English claims only, and anything unclear counts as no claim: a missed
// claim is caught by the CI check, while a wrong one makes Claude continue for nothing.
const CLAIM = new RegExp("\\b(?:done|finished|implemented|shipped|all set|(?:is|are|now|fully) (?:now |fully )?"
  + "(?:complete|completed|fixed|ready|in place|working)|(?:I|I've|have|has) (?:now )?(?:completed|fixed|built))\\b"
  // As a sentence of its own: "Fixed." and "Completed the redesign."
  + "|^\\W*(?:completed|fixed)(?=\\W*$| (?:the|a|an|all|it|both)\\b)", 'i');
const NOT_A_CLAIM = /^\W*(?:nothing|none|no|neither)\b|\b(?:not|never|once|when|until|after|before|if|will|would|should|almost|nearly|partly|partially)\b|n't\b/i;
const NAMES_OPEN_WORK = new RegExp('\\b(?:still (?:open|missing|pending|needs?|to do)|(?:is|are|remains?) open|'
  + '(?:has|have|is|are|was|were)(?: not|n\'t) (?:yet )?(?:been )?run|(?:not|isn\'t|aren\'t) (?:yet )?'
  + '(?:done|complete|finished|implemented|ready|verified)|unverified|remaining|remains|(?:is|are) missing|'
  + 'next,? I(?:\'ll| will))\\b', 'i');
/** How often one session is stopped about one feature, whatever changes in between. A higher `stopBlocks` raises it. */
const MAX_BLOCKS = 3;
/** The last question mark has no other sentence after it. */
const ENDS_WITH_QUESTION = /[?？][^.!?？\n]*$/;

/** True when the message says that the work is complete, names nothing that is open and asks nothing. */
function claimsCompletion(message) {
  if (typeof message !== 'string') return false;
  const text = message.replace(/```[\s\S]*?```|`[^`\n]*`/g, ' ').replaceAll('’', "'").trim();
  if (ENDS_WITH_QUESTION.test(text) || NAMES_OPEN_WORK.test(text)) return false;
  return text.split(/(?<=[.!?:])\s+|\n+/).some((sentence) => CLAIM.test(sentence) && !NOT_A_CLAIM.test(sentence));
}

/** The names of the features, or in `problem` why nobody can read them. */
function readNames(root) {
  try {
    return { names: featureSlugs(root) };
  } catch (error) {
    if (!error.isUnreadable) throw error;
    return { problem: error.message };
  }
}

function handle({ session_id: session, last_assistant_message: message }, { root, config }) {
  if (config.enforcement === 'off' || !claimsCompletion(message)) return null;
  const { names, problem } = readNames(root);
  if (problem) {
    // Only a person can repair it, so Claude has no reason to go on, also in "block".
    return isFirst(root, session, 'stop unreadable') ? {
      systemMessage: `UX Superpowers: ${problem}. Until then nobody knows whether this work is verified.\nNext: ${uxCommand('status')}`,
    } : null;
  }
  const edited = names.filter((name) => hasNote(root, session, `edited ${name}`));
  // While a person has to decide, stopping is right.
  if (!edited.length || pendingRequests(root).length) return null;

  // stop_hook_active is no use as a limit: it starts again after every tool call.
  const isBlocking = config.enforcement === 'block';
  const limit = isBlocking ? config.retries.stopBlocks : 1;
  const due = unverified(root, edited).filter(({ feature, digest }) =>
    takeTurn(root, session, `stop ${config.enforcement} ${feature} ${digest}`, limit)
      // Every recorded result changes the digest, so that limit alone could go on for ever.
      && (!isBlocking || takeTurn(root, session, `stop block ${feature}`, Math.max(MAX_BLOCKS, limit))));
  if (!due.length) return null;
  const text = describeUnverified(due);
  if (!isBlocking) return { systemMessage: `UX Superpowers: ${text}` };
  return { decision: 'block', reason: `${text}\nDo what is missing, or tell the user that verified is still open and why.` };
}

module.exports = { claimsCompletion, handle };
