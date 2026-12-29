---
name: client-state-management
description: "Use when a screen keeps server data beside filters, choices or drafts, when a change shows before the server has confirmed it, or when somebody proposes a state library."
---

# Client state management

Decide where each value lives, so that the screen never shows something that nobody knows.

## Needs

- **`project/frontend-architecture.md`:** required for a new product, a feature and a redesign. Without it, stop and name the skill
  `frontend-architecture`. A bug fix, a refactor or an emergency goes by it if it is there, and otherwise by the existing code.
- **A passed `handoff`:** with the module `ux` on, a new product, a feature and a redesign start only when `ux status <feature>` shows
  `handoff` as `passed` or `waived`. Otherwise stop and give its `Next:` line. Bug fixes, refactors and emergencies do not wait.
- `SCR` and `API` nodes: optional. They say what the screen shows and how each change can fail. Without them, take both from the code
  and the contract of the server, and say so.
- `state.md` and `data.md` of the profile that `ux stack` names, if there is one.

## Do

1. **List the values before you write code.** For each one: who owns it (the server, the address, this screen), or that it is computed.
   The way of the project decides where it lives.
2. **Keep what the server sent as it came,** in one place. Filters, the chosen ID and open panels stand beside it. What people see is
   computed from both and stored nowhere.
3. **Show a change before its answer only if it can be taken back** and nobody acts on it before then. Money, bookings, messages to others
   and final deletions wait for the answer.
4. **Hold such a change beside the server data,** by ID, and lay it over them while rendering:
   - Confirmed: put the answer into the server data and drop the change.
   - Refused: drop this change only. A saved copy of the whole list would also undo the others.
   - A list that was asked for before the newest answer is older than it. Do not use it: ask again.
   - Two changes of the same thing go one after the other, and the last one holds.
5. **Give every change an end.** Without an answer in time, nobody knows if it counts. Say so, and ask the server again and again:
   - It has the new value: the change counts.
   - It has the old one: that proves nothing yet, because the change may still arrive. Keep saying that nobody knows, let the
     next change of the same thing wait, and ask on until this one can no longer arrive. The contract or the person says when; otherwise
     ask for the time limit of the request.
   - Then say what the server has. If it cannot be read, say that nobody knows, and offer to check again.
   - A refusal after an unknown change says nothing about that one: read the list again before you tell the refusal.

   If nobody has decided how long to wait, take 10 seconds. A time that you chose goes into `handoff-notes.md`.
6. **Nothing goes back without a word.** Keep the messages by ID too, so that no failure hides another. Each one names the thing and says what
   the app knows about the change, where it can be seen even if the filter hides the thing itself. It stays until the person closes it or tries
   again, or a list has what they wanted.
7. **Add no library** as long as the existing means can do it. If they cannot, write down the value, what fails today and the command
   to install it. The person decides. Build the rest without it.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- The code in the files of the `PCMP` nodes, with the list of step 1 in their `notes`. A file that is not in `files` yet is added: that
  reopens `handoff`, so say why.
- Tests for the orders that go wrong: two changes at once of which both fail, an old list after a new answer, no answer although the change is
  stored seconds later, and no answer while the list cannot be read.

Main session: `ux lint <feature>`. Requests, their types and time limits belong to the skill `api-integration`.

## Done when

- Each value of the list has one owner and stands in one place.
- A failed change goes back alone, and a message names it. Two failures give two messages.
- Each waiting state ends by itself or with a button. After no answer, nothing says "not saved" while the change can still arrive.
- `package.json` has no new package, or the person has agreed to it.

## Stop when

- The design does not say what people see while a change waits, fails or stays unknown. The gap goes back to `prototype-design`. A bug fix takes it to
  the person.
- The server cannot tell what it has stored, so nobody could find out. Name the request that is missing.
