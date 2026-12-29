---
name: ux-handoff
description: "Use when a design is approved and has to be handed to whoever builds it: acceptance criteria, components with file paths, API contract, and what is decided or open."
---

# UX handoff

Turn an approved design into something that can be built and tested without asking again.

## Needs

- **`REQ`, `SCR`, `CMP` and `PROTO` nodes:** required. Missing screens: `ux-blueprint`. Missing prototype or components:
  `prototype-design`. `ux status <feature>` has to show `design` as `passed` or `waived`; otherwise its `Next:` line says what to do.
- **`project/frontend-architecture.md`:** required while the module `frontend` is on. Without it, stop and name the
  skill `frontend-architecture`. As long as the document is not signed, `handoff` cannot pass.
- `TOK` and `COPY` nodes: optional. Without `COPY`, the words of the prototype count.
- The existing code, if there is any: its components, its folders, its tests.

## Do

1. Open the prototype in every state. Hand over what is there, not what you would like to be there. An agent without a shell reads the
   HTML of the prototype and its `screenshots/`: main session takes a picture that is missing, and runs all `ux` commands.
2. Write the acceptance criteria. Each `AC` proves one thing that a test in a browser can see:
   - at least one for each requirement in scope, and one for each state in which the person could lose something, be misled or be
     stuck. A state that only looks different needs none.
   - `given` holds the data that the test needs, `when` one action, `then` the exact words or the element that appears, and what
     must not appear.
   - data that several criteria need stands once, under **Test data** in `handoff-notes.md`. A `given` names it and says only what
     differs.
3. Write the components. One `PCMP` for each new or changed part that is built, tested and changed on its own, with `files` in the
   folders of the architecture. A shared component that exists is named with its file under `uses`, not built again. `states` says
   which states of the screen it shows.
4. Write the contract with the server. One `API` for each request: what is sent, what comes back, every way it can fail, and which
   state of the screen each failure leads to. If nobody has confirmed it, say `"assumed": true`.
   Ask also about a successful answer that fits none of your cases: a room can be missing from the list because it is taken, or
   because its next meeting is near. Name for each reason the state that shows it. If none does, see "Stop when":
   otherwise the code sends the forgotten one into a wrong message.
   If the server has an OpenAPI file, name the operation in `contract`: adding it later reopens the handoff.
5. Write `handoff-notes.md` with what no node says: **Decided** (do not reopen, with the ID of each), **Open for the build** (data,
   state, libraries, rollout), **Questions** (who has to answer, and what waits for it) and **Test data**. Do not repeat the nodes:
   `ux render` puts both together in `handoff.md`, which nobody edits. **Questions** is only for points that change no screen, such as an
   unconfirmed contract. A missing state or text is not one: see "Stop when".

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 6 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#6-handoff). A finished one:
[example](references/example.md).

- `handoff.json` with the `AC`, `API` and `PCMP` nodes, and `handoff-notes.md`.

Main session: `ux lint <feature>`, then `ux render <feature>`, which writes `handoff.md`, then `ux status <feature>`. When only the
approval is missing, compare the handoff with the prototype once more and run `ux approve <feature> handoff --by <role>`, or
`ux request <feature> handoff` if a person signs it.

## Done when

- Each `then` can be answered with yes or no by a test, and quotes the design word for word.
- Every requirement in scope and every state with a way to lose something has an `AC`.
- Every new or changed `CMP` is built by a `PCMP` that lists its files. Every other `CMP` is named as existing, with its file.
  A project without the module `frontend` needs no `PCMP`.
- Every failure in an `API` node leads to a state that the prototype shows.

## Stop when

- The design does not say what happens in a state in which a person can lose something, be misled or be stuck, such as a failure in
  the contract that no screen shows. Then ask for no approval of the handoff: the gap goes back to `prototype-design`, and the person
  signs the changed design. The handoff changes no design.
- The architecture and the design contradict each other.
