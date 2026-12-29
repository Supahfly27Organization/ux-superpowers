---
name: frontend-performance
description: "Use when a page or an action in the UI is slow or feels slow, when somebody asks to make it faster, or when it has to keep a time limit."
---

# Frontend performance

Measure, change what the numbers point to, measure again. A fast page is left alone.

## Needs

- **The running app:** required, built for production. If it does not start, stop: "not run, blocked", with the reason.
- **What feels slow:** which action, which computer. Without it, measure how each page opens and its main actions.
- **A limit in time:** from the person, `frontend-architecture.md` or a `REQ` node. Else the general ones below.
- `PCMP` nodes: optional.
- **The profile** that `ux stack` names: read its topic performance before you change code.

A faster page that looks and behaves as before is a `refactor`: it waits for no `handoff`. Any other change is a
design change: see "Stop when".

## Do

1. **Write down the limit of each action first.** The general ones ([web.dev](https://web.dev/articles/vitals), 2026-12-29):

   | What | Limit |
   |---|---|
   | The largest image or text in sight is drawn (LCP) | 2.5 seconds |
   | After a click, a tap or a key, the next picture is drawn: the page reacts (INP) | 200 milliseconds |
   | Things jump unexpectedly, as long as the page is open (CLS) | 0.1 |

   They are meant for three of four visits of real people, so your computer only gives a hint.
2. **An action has two numbers:** until the page reacts (INP), and until the finished result is there. The second has no general limit,
   but people feel it too.
3. **Measure with one script,** the same before and after: the production build, as much data as people really have, five runs or more.
   Note median, slowest run, computer, browser, size of the data, network, and whether the cache was empty.
   Every wait has an end. For slower computers, repeat the main actions with a slowed processor.
   If the runs differ by more than what you gained, you know nothing yet.
4. **Inside the limit, and the finished result quick? Leave that page alone.** Give the numbers, and what else could make it feel slow.
5. **Before the first change, record what the slow part does today:**
   - the keys, and where the focus is after an action
   - what a screen reader gets: the number and order of the roles in the accessibility tree
   - what the browser does with the page: its search, selecting and copying all, printing
   - a picture in a wide and in a narrow window

   When no component and no style will change, such as for a request, the tests and one picture are enough.
6. **Find the cause in a recording** of the profiler: waiting for data, computing, drawing by the framework, or layout by the browser?
7. **One change at a time, the largest part first, and measure after each one:**
   1. Do less work: compute once what does not change, load at the same time.
   2. Draw less again: only what changed.
   3. Let the page react first and the heavy part follow, in every slow action. The profile names what the framework offers for it.
      Nothing gets quicker, so give both numbers. Show that the result is still coming.
   4. Only then leave out what is not in sight, or load it later. This often takes something away from people, even when it is
      "still in the page": repeat step 5.

   Take back a change that brings nothing you can measure. **Stop when the limit is kept and no needless work is left.**
8. **Repeat step 5 and compare.** Then run the tests, the type check and the build.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. See the [example](references/example.md).

- The code, and a test for each behavior that you nearly lost. No time limit in a test.
- The script, beside the tools of the project or in the report.
- The report:
  - a table with action, limit (and who decided it), both numbers before and after, and how it was measured
  - what each change brought by itself
  - what step 5 showed, before and after
  - the pages left alone, with their numbers
  - what was not measured, such as other browsers
- A `PCMP` node only when it is no longer true. That reopens `handoff`.

For a limit that is still missed, the main session:
`ux finding <feature> --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>`.
Then `ux status <feature>`.

## Done when

- Each action has both numbers, before and after.
- Each action is inside its limit, or the report says who decides.
- Nothing of step 5 is worse, or a person agreed to it.
- No file of a fast page changed.

## Stop when

- What is left can only be won by a change that people notice: fewer things, another layout, or something of step 5 that
  is lost. List each way without a loss that you tried, with its numbers, then what the change costs and brings. A person decides.
  Leave the app at the last step that cost nothing.
- The time is lost in the server. Name the request and its time.
- It needs a new package. Say "not run, blocked" with the command.
