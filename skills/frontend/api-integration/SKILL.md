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
- The contract of the server, best as OpenAPI. Without one, take the requests from its code or the person and mark them `"assumed": true`.
- `data.md` and `security.md` of the profile that `ux stack` names, if any.

## Do

1. **Tie each `API` node to the contract** with `contract`, see
   [file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#6-handoff). Compare fields,
   null, missing ones and every status. Where the two differ, the person says which one holds.
2. **Take the types from the contract.** Use the generator of the project. If there is none, install none: write the types by hand in the
   folder for the server, each with the name of its schema, and add a test that reads the contract file and fails when fields, `required`,
   null or enum values differ from the code.
3. **Check each answer where it comes in,** also the body of a failure: it can be empty, HTML from a proxy, or lack a field. A read
   that cannot be used is a failure, never a blank page.
4. **Give each request an end,** the reading of the body included. If nobody has decided how long to wait, take 10 seconds and write it
   into the node as assumed.
5. **Reading:**
   - The newest question counts, also for further pages. Stop the old request, and check again before you use an answer.
   - Repeat only `GET` and `HEAD`, and only after no answer, `408`, `429` or `5xx`: twice at most, with a longer pause each time and
     `Retry-After` respected. Then say it, and leave the next try to the person. What is there stays.
6. **Changing something.** The app never sends it again by itself. Sort each result:

   | Result | Means |
   |---|---|
   | The success of the contract, with a body that can be used | It happened |
   | A status for which the contract says that nothing changed, and `400` to `499` except `408` | It did not happen |
   | No answer, time over, `408`, `5xx`, any other success | **Unknown** |

   When it is unknown, find out before you claim anything:
   - Say that you are checking, and keep people from sending the same thing again meanwhile. Read what would show the result.
   - Found: it happened. **Not found proves nothing yet,** because the server may still be at work. Ask again until it can no longer
     happen. The contract or the person says when; otherwise ask for as long as the time limit of the request, and note it.
   - Then say that it is not there, and offer to send it again. If the reading fails too, say that nobody knows, and offer to check.
   - If the contract knows a key against doubles, send one, and the same one for each try of the same thing.
7. **A newer answer beats what the app remembers.** "Yours" is true until a later list says otherwise.
8. **Sign-in:** after `401`, keep what people have typed, repeat nothing and lead to the sign-in. No token in `localStorage`, and no secret in
   the code or in a `VITE_` value: everybody can read them.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- The requests, their types and checks in the folder that the architecture names.
- `API` nodes with `contract`, `failures` for each result above, and `assumes` for what nobody has confirmed. `PCMP` nodes with every new file in
  `files`. Both reopen `handoff`, so say why.
- Tests with answers in the wrong order, each failure, an unusable body, no answer, and a change that was stored although its answer was lost.

Main session: `ux lint <feature>`. It reports an operation that the contract does not have, and secrets in component files.

## Done when

- Each request has an `API` node with `contract`, or with `"assumed": true`.
- A changed field in the contract breaks the type check or a test.
- No request without a time limit, and none that changes something is sent twice without a press.
- For each unknown result a test shows what the app says before, during and after finding out.

## Stop when

- The contract has a failure that no screen shows. The gap goes back to `prototype-design`. A bug fix takes it to the person.
- A result can be unknown and the server has no request to look it up. Name what is missing; the person decides.
- The contract and the real server differ. Show both answers, and change neither.
