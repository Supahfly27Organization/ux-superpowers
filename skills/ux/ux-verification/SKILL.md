---
name: ux-verification
description: "Use when the built interface has to be checked in the running app against its approved design: criteria, states, widths, keyboard and accessibility."
---

# UX verification

Find out whether the running app is what was approved. Someone who made neither the design nor the code does this.

## Needs

- **The running app:** its address, or the command that starts it, from the task or the project's scripts. Without it, the result is
  `blocked`.
- `AC`, `SCR`, `PROTO`, `COPY`, `CMP`, `TOK` and `PCMP` nodes, and `project/system.html`: optional. In a bug fix, a refactor or an
  emergency the expected behavior comes from the task, and the approved design from the feature that owns the component: the one whose
  `PCMP` node lists the changed file.
- Playwright and axe-core of the project. Install nothing. What is missing is "not run, blocked", with the command for a person, such
  as `npm install --save-dev @axe-core/playwright`.

## Do

### Main session: start the review

Start the agent `ux-superpowers:ux-qa` with the name of the feature, the check `ux-verification`, the address or start command and the
changed files, and up to three approved screens like it. For a repair, add the expected behavior and the feature that owns the
component. In a later round, add what [review rounds](../../orchestration/using-ux-superpowers/references/review-rounds.md) asks for.
Say nothing about how good the result is.

### Reviewer: check

Stop only an app that you started.

1. **Old findings.** Try each `critical` and `major` one in `findings/` that was recorded as `fixed` since the last evidence.
2. **Tests.** In every round, run all tests of this feature with the project's Playwright and keep the JSON report. Then read each
   test that carries `@<AC ID>`: does it do what `when` says and check all of `then`? A test that would pass without the behavior
   is a finding.
3. **States.** Bring the app into every state of the `SCR` nodes yourself, by answering its requests from the outside: slow, failed,
   refused, empty, long, no connection. For each, open the pictures of app and prototype at the same width. Compare
   words, order, what is biggest, typeface, color and spacing, and measure the main parts in both. A screen, state
   or message that the approved design does not show is at least `major`, also when a criterion asks for it.
   [Comparing](references/comparing.md) says how to measure and how to compare with other screens, what is no finding,
   and what a design that came back as a picture proves.
4. **Colors and stored pictures,** as described there: `${CLAUDE_PLUGIN_ROOT}/scripts/lib/browser-colors.cjs` lists colors that are no
   `TOK` value. Compare each picture of a visual test with the prototype.
5. **Widths.** Narrow (360 to 390 pixels), medium (768) and wide (1280 or more), narrow also with text at 200%.
   **Repeat every width, not only the narrowest, in Verdana (on Linux DejaVu Sans) with wide text spacing:**
   [how](references/comparing.md#wide-text). Look for cut or covered text, sideways scrolling and a wide window that only stretches
   the phone.
6. **Keyboard.** Go through each screen without a mouse. The focus is visible on every control, and not lost when the screen changes,
   also by itself. Changes are announced.
7. **axe-core** in every state. No violation means "no violation found", never "conforms to WCAG". A result for each criterion is
   the skill `accessibility-review`, if the task asks for it.
8. **In between.** Press twice. Reload while it works. Let the answer come late, or the request after it fail. Leave the tab and
   return.
9. **Is it true?** List every message that states a fact, good news too. For each: how does the app know it? What makes it false at
   once, and what later, while it still stands there? Try both.

A criterion counts as met only with a passed, tagged test. Without one it is not proven: name the test to write, with its `given`,
`when` and `then`. For a repair or an emergency without criteria of its own, your own steps with pictures are enough.

## Write

Nothing in the project but the JSON report of the tests. Return its path, a table with one row for each criterion and each state (how
it was checked, widths, result, picture), the messages, and the stored pictures that you compared. Then the findings, what was not
covered, and the verdict, as the agent file asks: [example](references/example.md).

### Main session: record it

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`.

Each finding, and always its verdict, also when all tests passed: [recording](references/recording.md) has the
commands. Before you call a feature verified, run `ux status <feature>` and tell the person the open findings, and critical and major
ones left as they are.

## Done when

- Every criterion has a passed, tagged test, or is named as not proven.
- Every state was seen in the app at three widths, also with wide text, or is named as not covered, and next to the prototype at each
  width that this has: narrow and wide, and 768 for the default and the hardest state. In a later round: what the task names and the
  change touches.
- Every finding names the place, the state and what the person sees.

## Stop when

- The app does not start, or shows another version than the changed files.
- A tool is missing. Finish what works without it.
- The design itself is wrong. Report it as a finding on the design.
