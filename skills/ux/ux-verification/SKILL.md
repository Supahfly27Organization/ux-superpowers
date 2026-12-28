---
name: ux-verification
description: "Use when the built interface has to be checked in the running app against its approved design: criteria, states, widths, keyboard and accessibility."
---

# UX verification

Find out whether the running app is what was approved. Someone who made neither the design nor the code does this.

## Needs

- **The running app:** its address, or the command that starts it, from the task or the project's scripts. Without it, the result is
  `blocked`.
- `AC`, `SCR`, `PROTO`, `COPY`, `CMP`, `TOK` and `PCMP` nodes: optional. In a bug fix, a refactor or an emergency the expected
  behavior comes from the task, or from the feature that owns the component.
- Playwright and axe-core of the project. Install nothing. What is missing is "not run, blocked", with the command for a person, such
  as `npm install --save-dev @axe-core/playwright`.

## Do

### Main session: hand it over

Start the agent `ux-superpowers:ux-qa` with the name of the feature, the check `ux-verification`, the address or start command and the
changed files. For a repair, add the behavior that is expected. Say nothing about how good the result is.

### Reviewer: check

1. **Tests.** Run the tests of this feature with the project's Playwright and keep the JSON report. Then read each test that carries
   `@<AC ID>`: does it do what `when` says and check all of `then`? A test that would pass without the behavior proves nothing:
   that is a finding.
2. **States.** Bring the app into every state of the `SCR` nodes yourself, by answering its requests from the outside: slow, failed,
   refused, empty, long, no connection. For each state take a picture of the app and of the prototype at the same width, and open
   both. Compare words, order, what is biggest, typeface, color and spacing. Say what differs, not that it "matches".
3. **Widths.** Narrow (360 to 390 pixels), medium (768) and wide (1280 or more), and the narrow one with text at 200%. Look for text
   that is cut off or covered, for sideways scrolling and for a wide window that is only a stretched phone.
4. **Keyboard.** Go through each screen without a mouse. The focus is visible on every kind of control, and it is not lost when the
   screen changes, also when nobody pressed anything. Changes are announced.
5. **axe-core** in every state, not only the first. No violation means "no violation found", never "conforms to WCAG".
6. **In between.** Press twice. Reload while it works. Let the answer come late, or the request after it fail. Leave the tab and
   return.

A criterion counts as met only with a passed, tagged test. Without one it is not proven: name the test to write, with its `given`,
`when` and `then`. For a repair or an emergency without criteria of its own, your own steps with pictures are enough.

## Write

Nothing in the project but the JSON report of the tests. Return its path and a table with one row for each criterion and each state:
how it was checked, at which widths, the result and the picture. Then the findings, what was not covered, and the verdict, in the
form that the agent file asks for. A finished one: [example](references/example.md).

Main session, where `ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`: record each finding with
`ux finding <feature>`, and the verdict as step 7 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#7-verified) says, with the report if there is one:
`ux evidence <feature> ux-verification --tool playwright --report <path> --by ux-qa:<agent-id>`.

## Done when

- Every criterion has a passed, tagged test, or is named as not proven.
- Every state was seen in the app next to the prototype, at three widths, or is named as not covered.
- Every finding names the place, the state and what the person sees.

## Stop when

- The app does not start, or shows another version than the changed files.
- A tool is missing. Finish what works without it.
- The design itself is wrong. Report it as a finding on the design. The verdict is about the app: it does not fail for a flaw that
  the approved prototype has too, unless people are shut out or lose something.
