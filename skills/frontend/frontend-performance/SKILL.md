---
name: frontend-performance
description: "Use when a page or an action in the UI is slow or feels slow, when somebody asks to make it faster, or when it has to keep a time limit."
---

# Frontend performance

Measure, change what the numbers point to, measure again in the same way. A page that is fast is left alone: that is a good result.

## Needs

- **The running app:** required, built for production. If it does not start here, stop: "not run, blocked", with the reason.
- **What feels slow:** which action, for whom, on which computer. Without it, measure how each page opens and its main actions.
- **A limit in time:** from the person, `frontend-architecture.md` or a `REQ` node. Without one, use the general limits below.
- `PCMP` nodes: optional.
- **The profile** that `ux stack` names: read its topic performance before you change code.

A faster page that looks and behaves as before is a `refactor`: it waits for no `handoff`. Any other change is a
design change: see "Stop when".

## Do

1. **Write down the limit of each action first,** so that you know when to stop. The general ones
   ([web.dev](https://web.dev/articles/vitals), 2026-12-29):

   | What | Limit |
   |---|---|
   | The main content is there | 2.5 seconds |
   | A click or a key shows its effect | 200 milliseconds |
   | Things that jump while the page loads (CLS) | 0.1 |

   They are meant for three of four visits of real people, so your computer only gives a hint. Say in the report which limits you used, and
   that nobody in the project decided them.
2. **Measure with one script,** the same before and after: the production build, as much data as people really have, five runs or more
   for each action, until its result can be seen. Note median, slowest run, computer, browser and size of the data. Every wait in it has an end. For slower
   computers, repeat the main actions with a slowed processor, as often before as after.
   If the runs differ by more than what you gained, you know nothing yet: measure again with nothing else running.
3. **Inside the limit? Leave that page alone,** also when its code could be nicer. Give the numbers, and what else could make it
   feel slow: the way there, the network, the computer.
4. **Before the first change, record what the slow part does today,** with a script or tests:
   - the keys: Tab, arrows, Home and End, and where the focus is after an action
   - what a screen reader gets: the number and order of the roles in the accessibility tree of the browser
   - what the browser does with the page: its search, selecting and copying all, printing
   - a picture in a wide and in a narrow window
5. **Find the cause in a recording** of the profiler, not only by reading. What takes the largest part: waiting for data, computing,
   drawing by the framework, layout by the browser?
6. **One change at a time, the largest part first, and measure after each one:**
   1. Do less work: compute once what does not change, look up instead of searching, load at the same time.
   2. Draw less again: only what changed.
   3. Only then leave out what is not in sight, or load it later. This often takes something away from people. That the content is
      "still in the page" proves nothing: repeat step 4.

   Take back a change that brings nothing you can measure. **Stop when the limit is kept:** more code has to be
   maintained.
7. **Repeat step 4 and compare,** all of it. Then run the tests, the type check and the build.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- The code, and a test for each behavior that you nearly lost. No time limit in a test: computers differ.
- The script of step 2, where the project keeps such tools, or else in the report.
- The report:
  - a table with action, limit, before and after, and how it was measured
  - what each change brought by itself
  - what step 4 showed, before and after
  - the pages that you left alone, with their numbers
  - what was not measured, such as other browsers and real computers
- A `PCMP` node only when it is no longer true. That reopens `handoff`.

Main session, for a limit that is still missed:
`ux finding <feature> --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>`.
Then `ux status <feature>` names the checks that are out of date.

## Done when

- Each action has numbers before and after, from the same script.
- Each action is inside its limit, or the report says what is missing and who decides.
- Nothing of step 4 is worse, or a person agreed to it.
- No file of a fast page changed.

## Stop when

- The limit can only be kept by a change that people notice: fewer things, another layout, or something of step 4 that
  is lost. Say what it costs and brings. A person decides. Leave the app at the last step that cost nothing.
- The time is lost in the server. Name the request and its time.
- It needs a new package. Say "not run, blocked" with the command.
