# Project status

Last updated: 2026-12-30. Update this file at the end of each work session.

## Where we are

Milestone 1 is built, reviewed and, with the owner's approval, merged into `main` (2026-12-28). All 28 tasks of milestones 2 and 3 are
built and reviewed. The final review is done and its corrections are merged. Release 0.2.0 is, with the owner's approval, merged into
`main` (2026-12-29).

| Stage | State |
|---|---|
| Specs | Done |
| Upstream research and skill matrix | Done |
| Architecture | Approved 2026-12-28 |
| Milestone 1 plan (core, 9 tasks) | Approved 2026-12-28 |
| Milestone 1 build | Done and reviewed, see below |
| Milestones 2 and 3 plan | [Approved 2026-12-28](superpowers/plans/2026-12-28-milestones-2-3-ux-and-frontend.md) with 24 tasks. On 2026-12-29 the owner agreed to four more: 25 to 28 |
| Milestones 2 and 3 build | All 28 tasks done and reviewed, see below |
| Final review | Done, nothing critical. Its corrections are merged. The changes of the look after it had reviews of their own |
| User guides | Checked against the code on 2026-12-29, and corrected |
| Release 0.2.0 | Merged into `main` with the owner's approval, 2026-12-29 |
| Release 0.2.1 | Four [small corrections](release-notes.md), asked for by the owner. Merged into `main` with the owner's approval, 2026-12-30 |

### Milestones 2 and 3 tasks, parts 1 and 2

| Task | State |
|---|---|
| 1. Say when a UI folder setting matches nothing | Done and reviewed |
| 2. A signature of its own for the brief of a new product | Done and reviewed |
| 3. The contract that both modules use | Done and reviewed. Features whose `structure` had passed open again until every screen describes all ten states |
| 4. Verdicts from a browser report | Done and reviewed. Needs Playwright 1.64 or later in the user's project |
| 5. Three independent reviewers | Done and reviewed. Real models have run them in tasks 6 and 7. In auto mode nothing asks for a missing verdict |
| 6. First versions of six skills | Done and reviewed. Tried by agents on one new screen and one feature in an existing app, never with a real person. The last changes to handoff, code and check texts were tried in task 7 |
| 7. The first screen, then stop | Done and reviewed: `examples/room-booking`. The owner has judged it and agreed on 2026-12-29. An extra review found two false sentences in the app after the chain had passed it; both are corrected. Its weak wide window was drawn again in task 26 |

### Milestones 2 and 3 tasks, part 3

| Track | Tasks | State |
|---|---|---|
| First | 25 stop rule and early trials | Done and reviewed. The design reviewer now finds an empty wide window and a broken order, in one trial |
| UX | 8 to 14 | Done and reviewed: 8 brief and research, 9 navigation and flows, 10 behavior and wireframes, 11 texts, 12 look and design system, 13 Claude Design and wide prototypes (tried with the owner in their Claude account on 2026-12-29: 24 of 24 pictures came back, a comment approves nothing). 14 reviews and usability |
| Frontend | 15 to 20 | Done and reviewed: 15 architecture and React, 16 components, 17 state and server requests, 18 tests, 19 from design to code, 20 performance and hooks |
| Core | 21 | Done and reviewed. The CI check ran on GitHub: an approved change passed, an unapproved one was stopped |
| One look | 27 checks for type, corners and doubled components, 28 one page with the whole system | Added on 2026-12-29. Both done and reviewed. In the trial with a shop, three lists designed in three sessions look and work the same, after one correction of the texts. The look itself missed its aim there (nobody saw "handmade"); `visual-design` was changed for that and compared in task 24 |
| Last | 26 the example with a wide layout | Done and reviewed: `examples/room-booking` was redesigned with the redesign playbook. Two larger findings stay in it for 0.2.0, as the owner decided on 2026-12-29, and 19 small ones are still open. A fault that showed only on Linux, where typefaces are wider, is corrected. The old walk through a new product is only in git |
| Part 4 | 22 playbooks | Done and reviewed, also beside Superpowers and Product Superpowers |
| Part 4 | 23 evaluation | Done and reviewed. Of the four sets one was run: Claude found the right skill in 29 of 30 requests, but took one of ours once for a server, so by the rule the set counts as failed. The owner decided not to run the other three. Nothing measured says yet that work with the plugin is better than without |
| Part 4 | 24 release and final review | License notices, a trial of install, update and uninstall, the release texts and the final review are done. The look was compared with plain Claude's four times, and `visual-design` was changed after each: see "Open points" |

Progress, review results and rulings are in the local ledger
`.superpowers/sdd/2026-12-28-milestones-2-3-ux-and-frontend/progress.md`, which is not committed.

### Milestone 1 tasks

| Task | State |
|---|---|
| 1. Package skeleton, hashing, paths | Done and reviewed |
| 2. Schemas, configuration, records | Done and reviewed |
| 3. Invalidation and checkpoint status | Done and reviewed |
| 4. Map files to components | Done and reviewed |
| 5. Approval requests and command line | Done and reviewed |
| 6. CI check | Done and reviewed. Ran on GitHub on 2026-12-29, see task 21 |
| 7. Hooks | Done and reviewed |
| 8. Entry skill | Done and reviewed, four model runs done |
| 9. Live checks, documentation, release package | Done and reviewed. Installed through the marketplace from a local clone on Windows. A clone from GitHub and an update from 0.1.0 were tried on 2026-12-29 |
| Independent review of the whole branch | Done. The fixes are made and were reviewed again |

The decisions made during the build are in [decisions.md,
D4](../spec/decisions.md#d4-decisions-made-while-building-milestone-1-2026-12-28). Progress and review results are in the
local ledger `.superpowers/sdd/2026-12-28-milestone-1-core/progress.md`, which is not committed.

## What the project owner decided

- The architecture, with recommendations 1 to 8, and the milestone 1 plan are approved.
- **Build method: subagent-driven.** A fresh agent builds each task and another agent reviews it before the next task, using
  `superpowers:subagent-driven-development`. An independent review of the whole branch comes at the end.
- Run work in parallel as much as possible.
- No skill may depend on a third-party system, such as Figma (D1).
- The interface must look good, not look AI-made, and have personality (D2).

Details are in [decisions.md](../spec/decisions.md).

## What to read, in order

1. This file
2. [Decisions](../spec/decisions.md)
3. [Milestone 1 plan](superpowers/plans/2026-12-28-milestone-1-core.md) and
   [milestones 2 and 3 plan](superpowers/plans/2026-12-28-milestones-2-3-ux-and-frontend.md)
4. [Architecture](architecture.md), the design that the plans implement

Only when needed: the [main spec](../spec/ux-superpowers-spec.md) and its
[frontend extension](../spec/frontend-engineering-extension.md) (the extension wins where they differ), the
[research findings](upstream-research.md), the [skill matrix](skill-selection-matrix.md) and the
[detailed notes](research/README.md). For tasks 2 and 3 use [note 11](research/11-state-and-gates.md). For tasks 7 and 9 use
[note 13](research/13-live-hooks.md) and the [live test harness](research/live-test-harness/README.md).

## Facts that are easy to get wrong

- **Test command.** `node --test tests/` fails on Node 22. Use the quoted glob in the plan.
- **Skill folders.** Nested skill folders load only if `plugin.json` lists each module folder. Otherwise no skill loads and
  `claude plugin validate` still passes, so tests count the skills.
- **No lockfile.** `package.json` with a lockfile makes Claude Code install packages.
- **Stop hook.** Claude Code's own limit on repeated stops resets after every tool call, so the plugin keeps its own counter.
- **Git Bash on Windows** rewrites arguments that start with `/`. Use `MSYS_NO_PATHCONV=1` for arguments such as `/compact`.

## Open points

- **Approvals by a program.** A script that starts Claude Code with the approval command is recorded as a person. Scheduled
  wakeups and subagents record nothing. Tasks made with `CronCreate` are not known in interactive sessions. See
  [hooks](hooks.md).
- **The prompt hint misses most UX requests.** On prompts it was not built on, it found 11 of 30 clearly worded and 8 of 100
  indirect ones, with 1 false alarm in 170. Claude has to pick up the skill from its description, which it did in 29 of 30
  requests of task 23.
- **Evaluation runs** use the owner's Claude subscription only. No API key and no separate bill.
- **Model runs.** The four short runs that the owner accepted with the plan are used. Ask before running more.
- **Changed from the plan and the architecture during the build:** see
  [decisions.md, D4](../spec/decisions.md#d4-decisions-made-while-building-milestone-1-2026-12-28). The agent leading the build
  decided these, and the owner can change them.
- **The event log of the hooks still only grows,** but an edit now reads only the part about its own file: about 0.14 s with 50,000
  old events, 0.85 s before.
- **The look does not reliably show the intended character, and is not shown to be better than plain Claude's.** In the trials of
  task 12, strangers never named two of the three intended traits in two of three directions. The owner then compared, without
  knowing which side had made what:
  - Six pairs in two rounds: plain Claude's preferred three times, ours twice, once the same.
  - Twelve designs without names, nine of them ours, after the method had changed (look before arrangement, one direction drawn
    freely). Judged only as a whole: too much picture. The tasks of all twelve asked for "the real thing large", so part of it
    may come from there.
  - A seventh pair in five pictures, with a first rule on how much picture (a76f560): ours preferred on three (jobs, building,
    failed job), plain Claude's on two (cannot be turned on, building on the phone). No answer for the whole or about the
    character. Plain Claude's colors were liked more, and neither side felt much like AI.
- **Limits of the seventh pair:** one person, one run for each side, one model. Our run drew only the screen with the jobs in
  three directions, an agent chose the one drawn freely, without our rules on looks, and the run derived the other screen from it.
  So the result says little about these rules. What a person who names products and chooses a direction adds, nobody has tried
  blind. Both runs could read remarks of the owner, also that they wanted to compare.
- **Tokens up to the prototype,** without the strangers who looked at the pictures: 215,000 to 254,000 against 98,000 to 138,000 in the
  six pairs, almost twice as many, and 346,000 against 203,000 in the seventh pair, 1.7 times as many. With the strangers it
  was 413,000 against 267,000.
- **Changed after the seventh pair and not tried:** one test for how much picture, a problem beside its thing, the work in the
  first view of a phone, color also where facts lead.
- **One browser test of the example can fail by chance** on a slow computer (`e2e/orders.spec.ts`, case 8), so the workflow `Web example` can turn
  red now and then. Probably the test is at fault, not the app: its clock starts at the minute at which it is stopped. Not tried yet.
- **Wide layouts are not proven to be better.** In one trial of task 13 the earlier skill did as well as the corrected one. The example of
  task 26 now uses a wide window well, but that is one screen and no measurement.
- **The CI check ran on GitHub** with one approved and one unapproved change. Approvals by people in a review of a pull request were
  only tried locally.
- **Local status can miss a changed file** that no component lists. Only the CI check reports it.
- **Not tested so far:** real-model reactions to hook messages, and the output quality of any upstream skill.
- **Evaluation note 12 is older than D1.** Where they differ, the skill matrix is right.

## Repository

- `Supahfly27Organization/ux-superpowers` on GitHub, public since 2026-12-28, branch `main`.
- Milestone 1 came from the branch `milestone-1-core`. Merging later milestones into `main` needs the owner's approval too.
- The upstream clones were temporary. The skill matrix lists each repository with its exact commit, so they can be cloned again.
