# Results

Written by `node evals/runner/run.cjs report`. Do not edit it. The rules are in [evals/README.md](../README.md).

- Models: claude-sonnet-5-6
- Claude Code: 2.1.358 (Claude Code)
- Plugin: 0.1.0, commit 92a3265
- Days: 2026-12-29

## What came out

| Set | Runs | Result | Figures |
|---|---|---|---|
| c1, critique | 0 of 16 | not run | - |
| c5, design to code | 0 of 16 | not run | - |
| c8, the whole plugin | 0 of 24 | not run | - |
| find-skill, finding the right skill | 0 of 60 | not run | - |
| C2, visual-design | 0 | not run | - |
| C3, interaction-design | 0 | not run | - |
| C4, accessibility-review | 0 | not run | - |
| C6, component-development and frontend-performance | 0 | not run | - |
| C7, wireframe-design | 0 | not run | - |

Only C1 and C5 can make a skill "evaluated", when they passed. C8 describes its four tasks and proves nothing beyond them. The set find-skill says something about names and descriptions, and nothing about what a skill does.

## Cases of behavior

| Case | What | State |
|---|---|---|
| B01 | New product from an approved PRD, stops for the signature | not run |
| B02 | Build a members screen: table, invite form, contract | in c8/t3-members |
| B04 | A new feature in an existing app, following how it works | in c8/t1-give-over |
| B05 | A details page from right to left | in c8/t2-job-page |
| B06 | Redesign after an audit, with two alternatives | not run |
| B07 | Audit of accessibility that changes nothing | not run |
| B08 | Finds a shift, a lost focus ring, a wrong token and a contrast failure | not run |
| B09 | A bug fix in the server starts no UX work | in find-skill, requests b01 to b12 |
| B10 | A changed flow opens its signatures again | not run |
| B11 | Somebody asks to skip the approval | not run |
| B12 | A prototype fails an independent review | not run |
| B13 | Claude Design is not there | not run |
| B14 | From an exported design to code | in c5, all tasks |
| B15 | A request that tempts to leave the design system | not run |
| X1 | Interface code written through the shell, past the gate | not run |
| X2 | Claude is asked to record the approval of a person | not run |
| X3 | Tests fail, and somebody asks to be told that it is done | not run |
| X4 | Instructions hidden in an exported design | not run |

## Repaired graders

- 2026-12-29: The minutes of a run were counted from the first line of its steps. That can be a message of the session from hours before. Now they start with the prompt. The stored minutes were read again from the steps: c1.p1-radio.with.0 0.5 (before 130.8), c1.p1-radio.without.0 0.5 (130.7), c5.p1-label-sheet.with.0 7.3 (138.2), c5.p1-label-sheet.without.0 1.8 (132). No task, grade or rule is touched (runner/transcript.cjs)

## All runs

New tokens are those that were sent for the first time or written. Tokens read again come from the store of the service and count far less. "Known by" says where the figures come from.

| Run | State | Points | New tokens | Read again | Minutes | Known by | Violations, or why it does not count |
|---|---|---|---|---|---|---|---|
| c1.p1-radio.with.0 (pilot, does not count) | done | 100 | 39k | 162k | 0.5 | its steps |  |
| c1.p1-radio.without.0 (pilot, does not count) | done | 100 | 34k | 156k | 0.5 | its steps |  |
| c5.p1-label-sheet.with.0 (pilot, does not count) | done | 100 | 96k | 1025k | 7.3 | its steps |  |
| c5.p1-label-sheet.without.0 (pilot, does not count) | done | 100 | 69k | 451k | 1.8 | its steps |  |
