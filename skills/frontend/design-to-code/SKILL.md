---
name: design-to-code
description: "Use when an approved design or handoff has to become UI code in the project, or when existing UI code has to be brought in line with an approved design."
---

# Design to code

Build the approved design with the parts and rules of the project, and say where the two differ.

## Needs

- **`project/frontend-architecture.md`:** required for a new product, a feature and a redesign. Without it, stop: main session writes it
  with the person first. Any other work goes by it if it is there, and otherwise by the existing code.
- **A passed `handoff`:** with the module `ux` on, a new product, a feature and a redesign start only when `ux status <feature>` shows
  `handoff` as `passed` or `waived`. Otherwise stop and give its `Next:` line.
- `AC`, `PCMP`, `CMP`, `TOK`, `COPY`, `SCR` and `PROTO` nodes: optional. Build from those that are there and name those that are not.
- **A design from outside,** with its files in `design-requests/`: read [imports](references/imports.md) first. It says what the files prove
  and which side wins.

## Do

1. **Search before you write.** List the parts of the screen. For each, look for a component, style, hook or helper that does nearly
   the same, by role and look and not only by name. Use it with the look that it has here: no style of the page changes it. Or extend
   it without changing it for others. Put what you found, or where you looked in vain, in the `notes` of the `PCMP`.
2. **Tokens before components.** Each `TOK` value stands in one place, as the project does it. Components use the name. A value
   that no token names is a difference: step 6. A person decides about new tokens.
3. **Tests before code.** Write a browser test for each `AC`, with the tag `@<AC ID>` and the data of its `given`. See it fail for
   the right reason, then build. Start with the hardest state. One test names every control and group by role and name, as with
   `toMatchAriaSnapshot`: axe-core does not report a group without a name.
4. **Build from the design without copying it.** It shows order, sizes and behavior, and the words where no `COPY` node has them. Its
   markup, styles, scripts and made-up data stay out. Keep the state of a screen in one value with a name for each case.
5. **Compare.** Take pictures of the app and the design in each state at the first width of the brief, and in the most important
   states at all three. Open both, and correct the code until each difference left has a reason.
6. **Record each difference that stays:**

   | Kind | Do |
   |---|---|
   | A component, token or `COPY` text of the project replaces what is drawn | Build with it and record a finding |
   | It cannot be built like this, or breaks a rule of the project | Build the nearest thing and record a finding |
   | A minor gap that no person would miss | Take the smallest sensible answer and record a finding |
   | A gap in what people see or can do: a state, a message, an action | Stop, see below |
   | You would do it better | Build it as approved, and propose a change to the person |

   A finding says what the design shows, what the code does and why. One for each decision. Never edit the design to match the code.
7. **A second finding with the same cause** means that the part is built wrong. Rebuild it, with tests for each order in which its
   events can come.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- The code and its tests, in the files that the `PCMP` nodes list. Another file for the same component is added to its `files`: that
  reopens `handoff`, so say why.
- For each difference: `ux finding <feature> --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>`.

Main session, when `ux lint <feature>` shows no error:

1. Run all tests with a [report](../../../docs/unit-test-reports.md#run-them-and-record-the-result) that has a new number, by the line there
   for your shell. Then the browser tests, the type check and the build.
2. `ux evidence <feature> engineering-tests --tool <vitest|jest> --report <path> --exit-code=<n> --by developer` computes the verdict.
   Add `--verdict fail` if anything else failed. With another test tool, give `--verdict` without `--tool`.
3. Two agents that wrote none of it: `ux-superpowers:frontend-reviewer`, and `ux-superpowers:ux-qa` as `ux-verification` describes. After a
   `fail`, see [review rounds](../../orchestration/using-ux-superpowers/references/review-rounds.md).

## Done when

- Every `AC` has a test with its tag that passes and would fail without the code.
- Every `PCMP` exists in its files, and its `notes` say what was searched.
- No color, size or text is written twice. Each comes from a token, a `COPY` node or the design.
- Each remaining difference is a finding or a proposal.

## Stop when

- Two approved things contradict each other and nothing here says which one wins, or a criterion cannot be met. Name both.
- The app would need a state that no approved design has. The app never shows one: the gap goes back to `prototype-design`, and the
  person signs the changed design first. Build the parts that do not wait for it.
- A library is missing. Say "not run, blocked" with the command.
