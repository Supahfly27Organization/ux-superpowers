# Project status

Last updated: 2026-12-28. Update this file at the end of each work session.

## Where we are

Milestone 1 is built and reviewed on the branch `milestone-1-core`, which is pushed. Whether it is merged into `main` is the
owner's decision.

| Stage | State |
|---|---|
| Specs | Done |
| Upstream research and skill matrix | Done |
| Architecture | Approved 2026-12-28 |
| Milestone 1 plan (core, 9 tasks) | Approved 2026-12-28 |
| Milestone 1 build | Done and reviewed, see below |
| Milestones 2 to 6 | Not planned in detail. Outline in the architecture, "Roadmap" |

### Milestone 1 tasks

| Task | State |
|---|---|
| 1. Package skeleton, hashing, paths | Done and reviewed |
| 2. Schemas, configuration, records | Done and reviewed |
| 3. Invalidation and checkpoint status | Done and reviewed |
| 4. Map files to components | Done and reviewed |
| 5. Approval requests and command line | Done and reviewed |
| 6. CI check | Done and reviewed. Never run as a GitHub workflow |
| 7. Hooks | Done and reviewed |
| 8. Entry skill | Done and reviewed, four model runs done |
| 9. Live checks, documentation, release package | Done and reviewed. Installed through the marketplace from a local clone on Windows. A clone from GitHub and an update are still to be tried |
| Independent review of the whole branch | Done. The fixes are made and were reviewed again |

All tasks are merged into `milestone-1-core`. The decisions made during the build are in [decisions.md,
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
3. [Milestone 1 plan](superpowers/plans/2026-12-28-milestone-1-core.md)
4. [Architecture](architecture.md), the design the plan implements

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
  indirect ones, with 1 false alarm in 170. Claude has to pick up the skill from its description. Measure this in milestone 2.
- **Paid evaluation budget.** Not decided. Needed before milestone 2.
- **Model runs.** The four short runs that the owner accepted with the plan are used. Ask before running more.
- **Changed from the plan and the architecture during the build:** see
  [decisions.md, D4](../spec/decisions.md#d4-decisions-made-while-building-milestone-1-2026-12-28). The agent leading the build
  decided these, and the owner can change them.
- **For milestone 2: the event log of the hooks only grows.** Every edit reads all of it, and nothing removes old events. After
  roughly ten weeks of heavy use, an edit takes about 0.7 s.
- **For milestone 2, first: say when an entry of `ui.include` matches no file.** `src`, `/src/**` or a backslash on Linux and
  macOS match nothing, and no command reports it. Such files are then not checked.
- **For milestone 2: small gaps of the CI check.** An exception does not help when a second repair or emergency is in the same
  pull request. An entry of `ui.exclude` that goes through a link can exclude the real folder too.
- **For milestone 2: two time limits in tests are too loose** to notice slow code (`routing` and `check-unknown`).
- **For the owner: a separate signature for the brief of a new product.** The architecture asked for one and the plan left it
  out. Today the brief is signed together with the structure.
- **For milestone 2: the CI check has never run as a GitHub workflow.** Only its shell script was tried locally.
- **Local status can miss a changed file** that no component lists. Only the CI check reports it.
- **Not tested so far:** real-model reactions to hook messages, and the output quality of any upstream skill.
- **Before adapting framework skills (milestone 3 onward):** most were only partly read and need a full read first.
- **Evaluation note 12 is older than D1.** Where they differ, the skill matrix is right.

## Repository

- `Supahfly27Organization/ux-superpowers` on GitHub, private, branch `main`, which has only documents so far.
- Milestone 1 is on the branch `milestone-1-core`. Merging into `main` needs the owner's approval.
- The upstream clones were temporary. The skill matrix lists each repository with its exact commit, so they can be cloned again.
