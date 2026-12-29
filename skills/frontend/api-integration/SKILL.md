---
name: api-integration
description: "Use when the app has to talk to a server: typed requests from a contract such as OpenAPI, failures, sign-in, time limits, repeating, paging, answers in the wrong order."
---

# API integration

Connect the app so that it claims only what the server has said.

## Needs

- **`project/frontend-architecture.md`:** required for a new product, a feature and a redesign. Without it, stop and name the skill
  `frontend-architecture`. A bug fix, a refactor or an emergency goes by it if it is there, and otherwise by the existing code.
- **A passed `handoff`:** with the module `ux` on, a new product, a feature and a redesign start only when `ux status <feature>` shows
  `handoff` as `passed` or `waived`. Otherwise stop and give its `Next:` line. Bug fixes, refactors and emergencies do not wait.
- `API` nodes: optional. Without them, write one for each request.
- The contract of the server, best as OpenAPI. Without one, take the requests from its code or the person, as `"assumed": true`.
- `data.md` and `security.md` of the profile that `ux stack` names, if any.

## Do

1. **Tie each `API` node to the contract** with `contract`, see
   [file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#6-handoff). Compare fields, null and every
   status. Where the two differ, the person says which one holds.
2. **Take the types from the contract.** Use the generator of the project. Without one, install none: write the types by hand, each with
   the name of its schema, and a test that reads the contract file and fails when fields, `required`, null or enum values differ.
3. **Check each answer where it comes in,** also the body of a failure: it can be empty, HTML, or lack a field. A read that cannot be used
   is a failure, never a blank page.
4. **Give each request an end,** the reading of the body included. If nobody has decided how long, take 10 seconds, as assumed.
5. **Reading:**
   - The newest question counts, also for further pages. Check that before you use an answer.
   - Repeat only `GET` and `HEAD`, and only after no answer, `408`, `429` or `5xx`: twice at most, with a longer pause each time or the
     one of `Retry-After`. After that, or if it asks for longer than the time limit, say it and leave the next try to the person.
     What is there stays.
6. **Changing something.** The app never sends it again by itself. Results:

   | Result | Means |
   |---|---|
   | The success of the contract, with a body that can be used | It happened |
   | A status for which the contract says that nothing changed, and `400` to `499` except `408` | It did not happen |
   | No answer, time over, `408`, `5xx`, any other success | **Unknown** |

   After an unknown try, a refusal of the next one, such as `404`, `409` or `412`, says nothing about the first: look it up.
   For a key against doubles, the contract says what `409` means.

   When it is unknown, find out before you claim anything:
   - Say that you are checking, and let nobody send the same thing again meanwhile. Read what shows the result.
   - Found, and it can only be this one: it happened. **Not found proves nothing yet:** it may still arrive. Ask on until it can no
     longer. The contract or the person says when; otherwise ask for the time limit of the request, as assumed.
   - Then say that it is not there, and offer to send it again. If the reading fails too, nobody knows: offer to check again.
   - If the contract knows a key against doubles, send the same one for each try of the same thing.
7. **A newer answer beats what the app remembers.** "Yours" is true until a later list says otherwise.
8. **Sign-in:** after `401`, keep what people have typed, repeat nothing and lead to the sign-in. Look up an unknown result after it.
   No token in `localStorage`, no secret in the code or in a `VITE_` value: everybody can read them.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- Requests, types and checks in the folder that the architecture names.
- `API` nodes with `contract`, `failures` for each result above, and `"assumed": true` while something is not confirmed: what,
  stands in `handoff-notes.md`. `PCMP` nodes with every new file in `files`. Both reopen `handoff`, so say why.
- Tests with answers in the wrong order, each failure, an unusable body, and a change that is stored seconds after its answer was lost.

Main session: `ux lint <feature>`. It reports missing operations, and secrets in component files.

## Done when

- Each request has an `API` node with `contract`, or with `"assumed": true`.
- A changed field in the contract breaks the type check or a test.
- No request without a time limit, and none that changes something is sent twice without a press.
- For each unknown result a test shows what the app says while and after finding out.

## Stop when

- The contract has a failure that no screen shows. The gap goes back to `prototype-design`. A bug fix takes it to the person.
- A result can be unknown and no request can look it up. Name what is missing; the person decides.
- The contract and the real server differ. Show both.
