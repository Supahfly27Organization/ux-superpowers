---
name: design-to-code
description: "Use when an approved design or handoff has to become UI code in the project, or when existing UI code has to be brought in line with an approved design."
---

# Design to code

Build the approved design with the parts and rules of the project, and say where the two differ.

## Needs

- **`project/frontend-architecture.md`:** required for a new product, a feature and a redesign. Without it, stop: main session writes it
  with the person first. A bug fix, a refactor or an emergency goes by it if it is there, and otherwise by the existing code.
- **A passed `handoff`:** with the module `ux` on, a new product, a feature and a redesign start only when `ux status <feature>` shows
  `handoff` as `passed` or `waived`. Otherwise stop and give its `Next:` line. Bug fixes, refactors and emergencies do not wait.
- `AC`, `PCMP`, `CMP`, `TOK`, `COPY`, `SCR` and `PROTO` nodes: optional. Build from those that are there and name those that are not.
- The libraries that the architecture or the code names. If one is not installed, give the command and let the person decide.

## Do

1. **Search first.** For each `PCMP`, look in the project for a component, a style, a hook or a helper that does the same or nearly
   the same, by role and look and not only by name. Reuse or extend it without changing it for others. Put what you found, or where
   you looked in vain, in the `notes` of the `PCMP`: that needs no new approval.
2. **Tokens before components.** Each `TOK` value stands in one place, in the way the project already does it. Components use the
   name. A value of the design that no token names is a difference: step 6.
3. **Tests before code.** Write a browser test for each `AC`, with the tag `@<AC ID>` and the data of its `given`. See it fail for
   the right reason, then build. Start with the hardest state.
   Let one test name every control and every group by role and name, as with `toMatchAriaSnapshot`: axe-core does not report a
   group without a name.
4. **Build from the prototype without copying it.** It shows words, order, sizes and behavior. Its markup, script, bar and made-up
   data stay out. Keep the state of a screen in one value with a name for each case, not in several flags.
5. **Compare.** Take a picture of the app and one of the prototype in each state at the first width of the brief, and in the most
   important states at a narrow, a medium and a wide one. Open both, and correct the code until you can explain each difference left.
6. **Record each difference that stays,** so that it does not end in the chat:

   | Kind | Do |
   |---|---|
   | The design cannot be built like this, or breaks a rule of the project | Build the nearest thing and record a finding |
   | A minor gap: a detail that no person would miss | Take the smallest sensible answer and record a finding |
   | A gap in what people see or can do: a state, a message, an action | Stop, see below |
   | You would do it better | Build it as approved, and propose a change to the person |

   A finding says what the design shows, what the code does and why. One finding for each decision, so that each can be closed by
   itself. Never edit the design to match the code.
7. **A second finding with the same cause** means that the part is built wrong. Rebuild it, with tests for each order in which its
   events can come. Do not patch it again.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- The code and its tests, in the files that the `PCMP` nodes list. Another file for the same component is added to its `files`: that
  reopens `handoff`, so say why.
- For each difference: `ux finding <feature> --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>`.

Main session, when all tests, the type check and the build pass: `ux evidence <feature> engineering-tests --verdict pass --by developer`.
Then two agents that wrote none of it: `ux-superpowers:frontend-reviewer`, and `ux-superpowers:ux-qa` as the skill
`ux-verification` describes. After a `fail`,
[review rounds](../../orchestration/using-ux-superpowers/references/review-rounds.md) says what comes next and when to stop.

## Done when

- Every `AC` has a test with its tag that passes and would fail without the code.
- Every `PCMP` exists in its files, and its `notes` say what was searched.
- No color, size or text of the design is written twice, and none is in the code that the design does not have.
- Each remaining difference is a finding or a proposal.

## Stop when

- Two approved things contradict each other, or a criterion cannot be met. Name both.
- The app would need a state that no approved design has. The app never shows one: the gap goes back to `prototype-design`, and the
  person signs the changed design first. Build the parts that do not wait for it.
- A library is missing. Say "not run, blocked" with the command.
- The change would alter an approved design. That is a request to the person, not a commit.
