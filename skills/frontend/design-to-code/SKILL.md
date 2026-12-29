---
name: design-to-code
description: "Use when an approved design or handoff has to become UI code in the project, or when existing UI code has to be brought in line with an approved design."
---

# Design to code

Build the approved design with the parts and rules of the project.

## Needs

- **`project/frontend-architecture.md`:** required for a new product, a feature and a redesign. Without it, stop: main session writes it
  with the person first. Other work goes by it, or by the existing code.
- **A passed `handoff`:** with the module `ux` on, these three start only when `ux status <feature>` shows `handoff` as `passed` or
  `waived`. Otherwise stop and give its `Next:` line.
- `AC`, `PCMP`, `CMP`, `TOK`, `COPY`, `SCR` and `PROTO` nodes, and `project/system.html`: optional. Name what is missing.
- **A design from outside,** with its files in `design-requests/`: read [imports](references/imports.md) first.

## Do

1. **Search before you write.** For each part of the screen, look for a component, style, hook or helper that does nearly the same, by
   role and look, not only by name. Use it with the look that it has here: no style of the page changes it. Or extend it without
   changing it for others. In a redesign, a signed `TOK` or `CMP` node wins over the component as it is: change the component itself,
   for all pages. Put what you found, or where you looked in vain, in the `notes` of the `PCMP`.
2. **Tokens before components.** Each `TOK` value stands in one place, as the project does it. Components use the name. Only a
   person decides on a new token: step 6.
3. **Tests before code.** Write a browser test for each `AC`, with the tag `@<AC ID>` and the data of its `given`. See it fail for the
   right reason, then build. Start with the hardest state. One test names every control and group by role and name, as with
   `toMatchAriaSnapshot`.
4. **Build from the design without copying it.** It shows order, sizes and behavior, and the words where no `COPY` node has them. Its
   markup, styles, scripts and made-up data stay out. A `CMP` new to the code comes from `system.html`. Keep the state of a screen in one
   value with a name for each case.
5. **Compare.** Take pictures of the app and the design in each state at the first width of the brief, and in the most important
   states at a narrow, medium and wide one. Open both, and correct the code until each difference has a reason.
6. **Record each difference that stays:**

   | Kind | Do |
   |---|---|
   | A component, token or `COPY` text of the project replaces what is drawn | Build with it: `minor` |
   | It has a value without a token, cannot be built like this, or breaks a rule of the project | Build the nearest thing: `major`, a person decides |
   | A gap that no person would miss | Take the smallest sensible answer: `minor` |
   | A gap in what people see or can do: a state, a message, an action | Stop, see below |
   | You would do it better | Build it as approved, and propose a change to the person |

   The first three are findings: what the design shows, what the code does and why. Never edit the design to match the code.
7. **A second finding with the same cause** means that the part is built wrong. Rebuild it, with tests for each order in which its
   events can come.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- The code and its tests, in the files that the `PCMP` nodes list. Another file for a component is added to its `files`: that
  reopens `handoff`, so say why.
- Report each `CMP` that is new: its `exists` comes with the next change of the system.
- For each difference: `ux finding <feature> --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>`.

Main session, when `ux lint <feature>` shows no error:

1. Run all tests with a [report](../../../docs/unit-test-reports.md#run-them-and-record-the-result) that has a new number, by the line
   there for your shell. Then browser tests, type check and build.
2. `ux evidence <feature> engineering-tests --tool <vitest|jest> --report <path> --exit-code=<n> --by developer` computes the verdict.
   Add `--verdict fail` if anything else failed. With another test tool, give `--verdict` without `--tool`.
3. Show the person the open `major` findings. What they accept gets `--status wont-fix` and a `--reason` that names them.
4. Two agents that wrote none of it: `ux-superpowers:frontend-reviewer`, and `ux-superpowers:ux-qa` as `ux-verification` describes.
   After a `fail`, see [review rounds](../../orchestration/using-ux-superpowers/references/review-rounds.md).

## Done when

- Every `AC` has a test with its tag that passes and would fail without the code.
- No color, size or text is written twice. Each comes from a token, a `COPY` node or the design.
- Each remaining difference is a finding or a proposal.

## Stop when

- Two approved things contradict each other and nothing here says which one wins, or a criterion cannot be met. Name both.
- The app would need a state that no approved design has. The app never shows one: the gap goes back to `prototype-design`, and the
  person signs the changed design first. Build the parts that do not wait for it.
- A library is missing. Say "not run, blocked" with the command.
