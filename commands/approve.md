---
description: Approve a UX Superpowers request with the code that Claude showed you
argument-hint: "<code> [reason]"
disable-model-invocation: true
---

The approval hook has already handled this command. Tell the user the result it reported. If no result was added to this conversation, the hook did not run and nothing was recorded: say so, and run `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" status`.
