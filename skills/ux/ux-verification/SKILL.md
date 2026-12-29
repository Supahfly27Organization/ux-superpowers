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

### Main session: start the review

Start the agent `ux-superpowers:ux-qa` with the name of the feature, the check `ux-verification`, the address or start command and the
changed files. For a repair, add the behavior that is expected. Say nothing about how good the result is.

### Reviewer: check

1. **Tests.** Run the tests of this feature with the project's Playwright and keep the JSON report. Then read each test that carries
   `@<AC ID>`: does it do what `when` says and check all of `then`? A test that would pass without the behavior proves nothing:
   that is a finding.
2. **States.** Bring the app into every state of the `SCR` nodes yourself, by answering its requests from the outside: slow, failed,
   refused, empty, long, no connection. For each state take a picture of the app and of the prototype at the same width, and open
   both. Compare words, order, what is biggest, typeface, color and spacing. Say what differs, not that it "matches". A screen, state
   or message in the app that the approved design does not show is at least `major`, also when a criterion asks for it.
3. **Widths.** Narrow (360 to 390 pixels), medium (768) and wide (1280 or more), and the narrow one with text at 200%. Look for text
   that is cut off or covered, for sideways scrolling and for a wide window that is only a stretched phone.
4. **Keyboard.** Go through each screen without a mouse. The focus is visible on every kind of control, and it is not lost when the
   screen changes, also when nobody pressed anything. Changes are announced.
5. **axe-core** in every state, not only the first. No violation means "no violation found", never "conforms to WCAG".
6. **In between.** Press twice. Reload while it works. Let the answer come late, or the request after it fail. Leave the tab and
   return.
7. **Is it true?** For each message that states a fact, ask how the app knows it, and try the case in which it is false.

A criterion counts as met only with a passed, tagged test. Without one it is not proven: name the test to write, with its `given`,
`when` and `then`. For a repair or an emergency without criteria of its own, your own steps with pictures are enough.

## Write

Nothing in the project but the JSON report of the tests. Return its path and a table with one row for each criterion and each state:
how it was checked, at which widths, the result and the picture. Then the findings, what was not covered, and the verdict, in the
form that the agent file asks for. A finished one: [example](references/example.md).

### Main session: record it

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`.

1. Each finding: `ux finding <feature>`, as step 5 of
   [file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#5-design) says.
2. The verdict that `ux-qa` gave, always, also with a report: passed tests alone would make a `pass` of its `fail`.
   `ux evidence <feature> ux-verification --tool playwright --report <path> --verdict <verdict> --by ux-qa:<agent-id>`.
   The tool refuses `--tool` without it. Without a report, leave out `--tool` and `--report`. A `pass` without one counts only in work without criteria.
3. Before you call a feature verified, run `ux status <feature>` and tell the person the open findings, and critical and major ones left
   as they are.

## Done when

- Every criterion has a passed, tagged test, or is named as not proven.
- Every state was seen in the app next to the prototype, at three widths, or is named as not covered.
- Every finding names the place, the state and what the person sees.

## Stop when

- The app does not start, or shows another version than the changed files.
- A tool is missing. Finish what works without it.
- The design itself is wrong. Report it as a finding on the design. Only a `minor` flaw that the approved prototype has too is no
  reason for a `fail`. A critical or major finding, an unmet criterion, a contradiction to the `SCR` node or a failure of WCAG A or AA
  is a `fail`, also when the prototype has it. The way out is a changed design, or a person who decides to leave a major finding as
  it is: only then `ux finding <feature> --id <finding-id> --status wont-fix --reason <who decided it, and why>`. The reviewer lists
  each one that it let pass for this reason. One that does not say which person decided it counts as open.
