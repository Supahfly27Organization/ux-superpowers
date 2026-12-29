---
name: frontend-testing
description: "Use when UI code needs tests for its acceptance criteria, when its tests have to be checked or run for evidence, or when a test fails now and then."
---

# Frontend testing

Show with tests whether the code does what was agreed. A test that fails for a good reason is a result.

## Needs

- **The code, and how it is tested here:** the tests that exist, the scripts in `package.json`, and "Tests and commands" in
  `frontend-architecture.md` if there is one. What the project uses wins. For the rules of the tools, read `testing.md` in the profile that
  `ux stack` names, such as [React with Vite](../../../profiles/react-vite/testing.md).
- `AC` nodes: optional. Without them, the expected behavior comes from the task or from what the app does today, and tests have no tags.
- `API` and `PCMP` nodes: optional. They give the answers of the server and the files.
- A test tool that is installed. If one is missing, that part is "not run, blocked", with the command for a person.

## Do

1. **Read the tests that exist against the criteria.** List for each what in `when` and `then` no test checks.
   A test may have been made weaker so that it passes: `skip`, a repeat, a longer wait, a check of less than the criterion says.
   Make it strict again. It is a finding, also if it passes then.
2. **Choose the cheapest level that proves it:**

   | What | Level |
   |---|---|
   | A rule without a screen: a limit, a format, a calculation | Unit test, with the last value that is accepted and the first that is not |
   | One component with many cases: messages, answers, orders of events | Component test. Its test answers the requests |
   | Focus, real keys, layout, moving between pages, and the way through the whole screen | Browser test |

   Every criterion keeps one browser test that does its `when` and checks all of its `then`: `ux-verification` proves the criterion
   by it. The cases behind it, such as each wrong input, stay below and are not repeated in the browser.
   Both carry its tag: [how to write it](../../../docs/unit-test-reports.md#tag-the-tests).
3. **Does something else happen while the screen waits for an answer?** If two requests can be under way, or a person can still press or
   type, first test the orders that you can think of. Then add one test with [random orders](references/random-orders.md) for the
   others, with a fixed number of rounds and a printed seed. A form that is locked until its only answer comes needs none.
4. **See each test fail.** One that already failed on the real code has shown it. For the others, break the behavior in a copy of the
   project in a temporary folder, never in the project: criteria that do not touch each other together, so that the browser tests run
   once or twice. One that still passes checks nothing: correct it.
5. **When a test fails, find out who is wrong.**
   - The test does not follow the criterion: correct the test.
   - The code does not: leave the test failing, and write a finding. Do not touch the code.
   - It fails now and then: look for the order of events behind it. A repeat or a longer wait hides a fault that people will meet.
   - The criterion can be read in two ways: write no test for one of them. Ask.
6. **Run everything**, with a [report](../../../docs/unit-test-reports.md#run-them-and-record-the-result), by the line there for your shell:
   only the exit code shows errors beside the tests. Then the browser tests, the type check and the build.

Never make a test weaker to get a pass: no `skip`, `only`, `todo`, `fails`, repeat, looser comparison or new snapshot that nobody read.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- The tests, where the project keeps them. Nothing else in the project changes, apart from the report and its output.
- In your reply: each criterion with its tests, their result and the break that they noticed; the findings; what no test covers.

Main session:

1. Each fault and each weakened test: `ux finding <feature> --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>`.
2. `ux evidence <feature> engineering-tests --tool <vitest|jest> --report <path> --exit-code=<n> --by frontend-qa:<agent-id>`.
   They give the verdict. Add `--verdict fail` if the type check, the build or a browser test failed, and `--source <glob>` for code that no
   `PCMP` node lists: a bug fix without nodes needs it. With another test tool, leave out `--tool` and give `--verdict`.
3. After a correction, run all tests and record again.

## Done when

- Every criterion has one browser test with its tag that checks all of `then`, or stands in the reply as not proven.
- Every limit and kind of answer in the criteria has a test below that.
- A screen that lets people act while it waits has a test with random orders, and the reply says how many rounds ran.
- The tests of every criterion were seen failing.
- Every failing or weakened test is a finding.

## Stop when

- Criteria contradict each other, or one can be read in two ways. Name both readings, and finish the tests that do not depend on it.
- The code cannot be tested without a change. Say which.
