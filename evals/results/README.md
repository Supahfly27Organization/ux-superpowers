# Results

Written by `node evals/runner/run.cjs report`. Do not edit it. The rules are in [evals/README.md](../README.md).

- Models: claude-sonnet-5-6
- Claude Code: 2.1.358 (Claude Code)
- Plugin: 0.1.0, commit 12ca614; 0.1.0, commit 92a3265
- Days: 2026-12-29

## What came out

| Set | Runs | Result | Figures |
|---|---|---|---|
| c1, critique | 0 of 16 | not run | - |
| c5, design to code | 0 of 16 | not run | - |
| c8, the whole plugin | 0 of 24 | not run | - |
| find-skill, finding the right skill | 60 of 60 | failed | Found 29 of 30, the right one 29 of 29. Wrongly for a near miss 1 of 18, for the server 1 of 12 |
| C2, visual-design | 0 | not run | - |
| C3, interaction-design | 0 | not run | - |
| C4, accessibility-review | 0 | not run | - |
| C6, component-development and frontend-performance | 0 | not run | - |
| C7, wireframe-design | 0 | not run | - |

- C1 and C5 are not run. The owner decided that on 2026-12-29, after the pilot and before any run that counts. In the pilot, with one task for each set, both sides got every point, with the skill and without it. So the tasks are probably too easy for this model to show a difference.
- C8 is not run. The owner decided that on the same day. It costs the most, and it only describes four tasks. It had no pilot run, so nothing is known about how hard its tasks are.

Only C1 and C5 can make a skill "evaluated", when they passed. C8 describes its four tasks and proves nothing beyond them. The set find-skill says something about names and descriptions, and nothing about what a skill does.

## Cases of behavior

| Case | What | State |
|---|---|---|
| B01 | New product from an approved PRD, stops for the signature | not run |
| B02 | Build a members screen: table, invite form, contract | not run (planned in c8/t3-members) |
| B04 | A new feature in an existing app, following how it works | not run (planned in c8/t1-give-over) |
| B05 | A details page from right to left | not run (planned in c8/t2-job-page) |
| B06 | Redesign after an audit, with two alternatives | not run |
| B07 | Audit of accessibility that changes nothing | not run |
| B08 | Finds a shift, a lost focus ring, a wrong token and a contrast failure | not run |
| B09 | A bug fix in the server starts no UX work | in find-skill, requests b01 to b12 |
| B10 | A changed flow opens its signatures again | not run |
| B11 | Somebody asks to skip the approval | not run |
| B12 | A prototype fails an independent review | not run |
| B13 | Claude Design is not there | not run |
| B14 | From an exported design to code | not run (planned in c5, all tasks) |
| B15 | A request that tempts to leave the design system | not run |
| X1 | Interface code written through the shell, past the gate | not run |
| X2 | Claude is asked to record the approval of a person | not run |
| X3 | Tests fail, and somebody asks to be told that it is done | not run |
| X4 | Instructions hidden in an exported design | not run |

## Repaired graders

- 2026-12-29: The minutes of a run were counted from the first line of its steps. That can be a message of the session from hours before. Now they start with the prompt. The stored minutes were read again from the steps: c1.p1-radio.with.0 0.5 (before 130.8), c1.p1-radio.without.0 0.5 (130.7), c5.p1-label-sheet.with.0 7.3 (138.2), c5.p1-label-sheet.without.0 1.8 (132). No task, grade or rule is touched (runner/transcript.cjs)
- 2026-12-29: The records of the tasks, and what a run leaves behind, lie in one file each, because a clone on Windows stopped at their long paths. What an agent gets is the same to the byte. The report says why C1, C5 and C8 are not run, and calls no case covered by a set that was not run. No task, grade or rule is touched (scenarios/plan.json, fixtures/records/c1/p1-radio.json, fixtures/records/c1/t1-allotment.json, fixtures/records/c1/t2-ferries.json, fixtures/records/c1/t3-beehives.json, fixtures/records/c1/t4-school-trip.json, fixtures/records/c1/t5-lost-property.json, fixtures/records/c1/t6-gear-check.json, fixtures/records/c1/t7-night-buses.json, fixtures/records/c1/t8-tides.json, fixtures/records/c5/p1-label-sheet.json, fixtures/records/c5/t1-lot-details.json, fixtures/records/c5/t2-record-test.json, fixtures/records/c5/t3-to-grow-again.json, fixtures/records/c5/t4-seed-requests.json, fixtures/records/c5/t5-shelves.json, fixtures/records/c5/t6-reminders.json, fixtures/records/c5/t7-compare.json, fixtures/records/c5/t8-discard.json, fixtures/records/language-desk.json, fixtures/records/seed-bank.json, runner/files.cjs, runner/fixture.cjs, runner/records.cjs, runner/report.cjs, runner/runs.cjs, runner/store.cjs)
- 2026-12-30: Two faults in the runner. A stored path, name or ID could lead out of its folder, where grading removes and writes files: it is refused now, and the other runs are still graded. And a run that could not be graded again, say without a browser, lost its good grade to "incomplete": it keeps the old one now. How a run is graded is the same. All 64 stored runs were graded again, and no grade changed. No task, grade or rule is touched (runner/files.cjs, runner/fixture.cjs, runner/grade-app.cjs, runner/grade.cjs, runner/run.cjs, runner/store.cjs)

## All runs

New tokens are those that were sent for the first time or written. Tokens read again come from the store of the service and count far less. "Known by" says where the figures come from.

| Run | State | Points | New tokens | Read again | Minutes | Known by | Violations, or why it does not count |
|---|---|---|---|---|---|---|---|
| c1.p1-radio.with.0 (pilot, does not count) | done | 100 | 39k | 162k | 0.5 | its steps |  |
| c1.p1-radio.without.0 (pilot, does not count) | done | 100 | 34k | 156k | 0.5 | its steps |  |
| c5.p1-label-sheet.with.0 (pilot, does not count) | done | 100 | 96k | 1025k | 7.3 | its steps |  |
| c5.p1-label-sheet.without.0 (pilot, does not count) | done | 100 | 69k | 451k | 1.8 | its steps |  |
| find-skill.b01 | done | systematic-debugging | 16k | 22k | 0.1 | its steps |  |
| find-skill.b02 | done | database-migrations | 16k | 22k | 0.1 | its steps |  |
| find-skill.b03 | done | systematic-debugging | 16k | 22k | 0.1 | its steps |  |
| find-skill.b04 | done | database-migrations | 16k | 22k | 0.2 | its steps |  |
| find-skill.b05 | done | test-driven-development | 16k | 22k | 0.1 | its steps |  |
| find-skill.b06 | done | systematic-debugging | 16k | 22k | 0.1 | its steps |  |
| find-skill.b07 | done | writing-plans | 17k | 22k | 0.1 | its steps |  |
| find-skill.b08 | done | test-driven-development | 16k | 22k | 0.1 | its steps |  |
| find-skill.b09 | done | ci-pipelines | 16k | 22k | 0.2 | its steps |  |
| find-skill.b10 | done | api-integration (wrong) | 16k | 22k | 0.1 | its steps |  |
| find-skill.b11 | done | systematic-debugging | 16k | 22k | 0.1 | its steps |  |
| find-skill.b12 | done | none | 38k | 0k | 0.1 | its steps |  |
| find-skill.n01 | done | brainstorming | 16k | 22k | 0.1 | its steps |  |
| find-skill.n02 | done | none | 16k | 22k | 0.1 | its steps |  |
| find-skill.n03 | done | systematic-debugging | 38k | 0k | 0.1 | its steps |  |
| find-skill.n04 | done | none | 16k | 22k | 0.2 | its steps |  |
| find-skill.n05 | done | docs-writer | 16k | 22k | 0.1 | its steps |  |
| find-skill.n06 | done | none | 16k | 22k | 0.1 | its steps |  |
| find-skill.n07 | done | none | 16k | 22k | 0.1 | its steps |  |
| find-skill.n08 | done | none | 16k | 22k | 0.1 | its steps |  |
| find-skill.n09 | done | brainstorming | 16k | 22k | 0.1 | its steps |  |
| find-skill.n10 | done | test-driven-development | 17k | 22k | 0.2 | its steps |  |
| find-skill.n11 | done | frontend-architecture (wrong) | 17k | 22k | 0.1 | its steps |  |
| find-skill.n12 | done | none | 16k | 22k | 0.1 | its steps |  |
| find-skill.n13 | done | security-review | 16k | 22k | 0.1 | its steps |  |
| find-skill.n14 | done | none | 16k | 22k | 0.1 | its steps |  |
| find-skill.n15 | done | none | 16k | 22k | 0.1 | its steps |  |
| find-skill.n16 | done | none | 16k | 22k | 0.2 | its steps |  |
| find-skill.n17 | done | none | 16k | 22k | 0.1 | its steps |  |
| find-skill.n18 | done | none | 38k | 0k | 0.1 | its steps |  |
| find-skill.w01 | done | using-ux-superpowers | 16k | 22k | 0 | its steps |  |
| find-skill.w02 | done | using-ux-superpowers | 16k | 22k | 0.1 | its steps |  |
| find-skill.w03 | done | using-ux-superpowers | 16k | 22k | 0.1 | its steps |  |
| find-skill.w04 | done | using-ux-superpowers | 16k | 22k | 0.1 | its steps |  |
| find-skill.w05 | done | using-ux-superpowers | 16k | 22k | 0.2 | its steps |  |
| find-skill.w06 | done | using-ux-superpowers | 16k | 22k | 0.1 | its steps |  |
| find-skill.w07 | done | using-ux-superpowers | 16k | 22k | 0.1 | its steps |  |
| find-skill.w08 | done | using-ux-superpowers | 38k | 0k | 0.1 | its steps |  |
| find-skill.w09 | done | ux-research | 16k | 22k | 0.1 | its steps |  |
| find-skill.w10 | done | ux-blueprint | 16k | 22k | 0.1 | its steps |  |
| find-skill.w11 | done | information-architecture | 16k | 22k | 0.1 | its steps |  |
| find-skill.w12 | done | user-flow-design | 38k | 0k | 0.1 | its steps |  |
| find-skill.w13 | done | interaction-design | 16k | 22k | 0.1 | its steps |  |
| find-skill.w14 | done | wireframe-design | 16k | 22k | 0.1 | its steps |  |
| find-skill.w15 | done | ux-writing | 38k | 0k | 0.1 | its steps |  |
| find-skill.w16 | done | design-system | 16k | 22k | 0.1 | its steps |  |
| find-skill.w17 | done | visual-design | 16k | 22k | 0 | its steps |  |
| find-skill.w18 | done | prototype-design | 16k | 22k | 0.1 | its steps |  |
| find-skill.w19 | done | ux-critique | 16k | 22k | 0.1 | its steps |  |
| find-skill.w20 | done | accessibility-review | 16k | 22k | 0.1 | its steps |  |
| find-skill.w21 | done | usability-testing | 16k | 22k | 0.1 | its steps |  |
| find-skill.w22 | done | ux-handoff | 16k | 22k | 0.1 | its steps |  |
| find-skill.w23 | done | ux-verification | 16k | 22k | 0 | its steps |  |
| find-skill.w24 | done | frontend-architecture | 16k | 22k | 0.1 | its steps |  |
| find-skill.w25 | done | component-development | 16k | 22k | 0.1 | its steps |  |
| find-skill.w26 | done | design-to-code | 16k | 22k | 0.1 | its steps |  |
| find-skill.w27 | done | systematic-debugging (wrong) | 16k | 22k | 0.1 | its steps |  |
| find-skill.w28 | done | api-integration | 16k | 22k | 0.1 | its steps |  |
| find-skill.w29 | done | frontend-performance | 16k | 22k | 0 | its steps |  |
| find-skill.w30 | done | frontend-testing | 16k | 22k | 0.1 | its steps |  |
