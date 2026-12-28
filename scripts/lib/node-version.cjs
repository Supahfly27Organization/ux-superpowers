'use strict';

// Read before anything else, also by a Node that is too old for the rest. So this file, ux.cjs and hook.cjs
// use only syntax that Node 10 can read. The tests look for operators that came later.

const NEEDED = 22;

/** The message for a Node that is too old, or null. */
function explainOldNode(version) {
  if (parseInt(version, 10) >= NEEDED) return null;
  return `UX Superpowers needs Node ${NEEDED} or later, this is ${version}. `
    + 'Install a newer Node, and make sure that `node` on the PATH starts it.';
}

module.exports = { explainOldNode };
