# Proposed architecture

> **Status: approved by the project owner on 2026-12-28,** with recommendations 1 to 8 in section 13. The evaluation budget
> (decision 9) is still open. Nothing described here is built yet. The evidence is in
> [upstream research](upstream-research.md) and the [skill selection matrix](skill-selection-matrix.md).
> [Section 13](#13-decisions) lists the decisions.

## 1. What it does

UX Superpowers takes a feature from accepted requirements to a verified interface, and can show the evidence for each step.
It answers four questions that no reviewed project answers together:

1. Was this design approved, by whom, and is it still the same design?
2. Which requirement does this screen or component serve?
3. Was the built interface checked against the approved design?
4. What must be reviewed again after this change?

**Success criteria for the first release**

- A UI edit without an approved design is reported before release, whichever tool made the edit.
- Changing one requirement reopens only the work that depends on it.
- A backend task sees no UX process at all.
- State survives compaction, a new session, a branch merge and a new worktree.
- On planted-defect tests, the plugin performs better than Claude without it. Any skill that does not is cut or reworked.

## 2. Structure

The state core knows nothing about Claude, Claude Design or any framework. Everything else is an adapter around it.

```mermaid
flowchart TB
  subgraph modules["Three modules"]
    O["Orchestration<br/>1 skill, routing, checkpoints"]
    U["UX/UI design<br/>16 skills, 6 agents"]
    F["Frontend engineering<br/>7 skills, 4 agents, profiles"]
  end
  subgraph core["State core, plain Node, no dependencies"]
    D["derive: compute gate status"]
    C["ux command line"]
  end
  subgraph adapters["Adapters"]
    H["Claude Code hooks"]
    P["Design providers:<br/>Claude Design, manual"]
    V["Verification:<br/>web, Windows, Android, iOS"]
    CI["CI check"]
  end
  O --> C
  U --> C
  F --> C
  C --> D
  H --> D
  CI --> D
  P --> C
  V --> C
```

Either working module can be used alone. The core is shared, because orchestration is not useful by itself.

## 3. Where it fits with the other frameworks

```mermaid
flowchart LR
  A["Product Superpowers<br/>discovery, PRD, stories"] --> B["UX module<br/>brief to approved design"]
  B --> C["Frontend architecture<br/>and contracts"]
  C --> D["Superpowers<br/>brainstorm, plan, build, review"]
  D --> E["Verification<br/>against approved design"]
```

- **Entry point:** after stories are approved, the only step where neither framework dictates the next skill.
- **Input:** we read their documents and store a reference and hash. Approval is confirmed once and recorded by us,
  because their files do not record it reliably.
- **Output:** a handoff document with "Decided, do not reopen" and "Open for engineering" sections. Every UI task repeats
  its tokens, copy and acceptance IDs, because Superpowers 6.4.2 can omit global constraints from task briefs.
- **Superpowers keeps** planning, TDD, debugging and per-task review. We add one frontend review per branch.
- **Without them,** a short local requirements list replaces the PRD, and the handoff can be implemented directly.
- **Conflicts** between workflows are reported, never resolved silently. We do not modify either plugin.

## 4. State

**Gate status is computed, not stored.** Each approval records hashes of what was approved. If that content changes by any
route, including another editor or a git merge, the approval no longer matches.

```text
docs/ux-superpowers/                 committed
  config.json                        policy and UI folders
  project/                           personality, design system, tokens, components, frontend architecture
  features/<feature>/                brief, blueprint, flows, screens, copy, handoff
    decisions/                       one file per approval, rejection or waiver
    evidence/                        one file per test or review result
    findings/
.ux-superpowers/                     local, ignored by git, safe to delete
  cache/  events/  sessions/  raw/
```

- **One file per decision.** In our test, 24 processes made 1,800 writes with none lost. A single shared state file lost
  1,721 of 1,800 without a lock, and conflicted when two branches approved different features.
- **JSON and Markdown only.** YAML would need a parser, and the plugin may not install dependencies.
- **IDs** such as `SCR-payment-k7q2` include random characters, so branches cannot allocate the same one.
- **A material change** is any change to a field that the schema does not mark as editorial. No model decides this.
- **Invalidation stops early.** Only direct dependents need review. Later items wait, and clear themselves if nothing they
  use changed.
- **Code changes invalidate test evidence, not the design approval.** If code and design differ, that is a finding or a
  design change request.

**Traceability:** requirement → story → flow → screen → component → acceptance criterion → production component → test →
evidence. The first release records requirement, screen, acceptance criterion, component file and evidence. API contracts and
tasks join with the frontend module.

## 5. Gates and checkpoints

All 14 gates from the specs exist internally. People see four checkpoints.

| Checkpoint | Gates | Passes when | Signature |
|---|---|---|---|
| **1. Structure** | G0, G1, G2 | Requirements accepted; brief, blueprint, flows and wireframes complete; every required state covered | Human. Greenfield work signs the brief separately |
| **2. Design** | G4, then G3 | Independent reviews done, no open critical finding, personality visible in the screens, prototype stored with its hash | Human |
| **3. Handoff** | G5, F0, F1 | Every requirement has a testable criterion; component and API contracts valid | Policy. F0 is signed once per project |
| **4. Verified** | F2, F3, F4, F5 and G6, F6 | Build and tests pass, frontend review done, interface matches the approved design | Computed. Human release approval is optional |

- **G6 and F5 are the same check** and share one record.
- **Reviews come before the design signature,** so the person signing sees the findings.
- **Rejection** needs a finding and lasts until the content changes.
- **Waivers** need a human, a reason, a scope and an expiry date. Critical findings are waived one at a time.

| Type of work | Checkpoints |
|---|---|
| Greenfield, redesign | All four. A redesign starts from an audit |
| New feature | All four. The design system is reused, and visual work covers only what is new |
| Bug fix, refactor | Tests and normal review. Checkpoint 4 only for affected approved components |
| Audit | None. Produces findings and changes nothing |
| Backend only | None |
| Emergency fix | Goes through with a logged reason. The missing checks are owed before the next normal release |

## 6. Human approval

1. A checkpoint is ready, and Claude shows what is to be approved and a short request code.
2. The person types `/ux-superpowers:approve <code>`.
3. A hook that fires only for typed commands records the decision and hashes. Claude cannot call this command.

The command line always records its caller as an agent. "Looks good" in chat does not count as approval.

**This is a record, not proof.** A program running under the same account can imitate a person or edit the files. Projects
that need assurance turn on the CI check together with a protected pull request approval.

## 7. Hooks

The 20 hooks in the specs become one small Node program registered on nine events.

| Event | Covers from the specs | Behavior |
|---|---|---|
| SessionStart | ux-bootstrap, frontend-stack-discovery, restoring after compaction | Adds at most 2,000 characters of current state. Silent in projects without UX work |
| UserPromptSubmit | ux-task-router | Suggests a workflow. Silent for backend tasks |
| UserPromptExpansion | Human approval | Records a typed approval |
| PreToolUse | ux-implementation-gate, design-system-protection, approved-design-contract, ux-release-gate, frontend-pr-gate | Checks UI edits, protected files and pull request commands |
| PostToolUse | ux-artifact-tracker, ux-change-detector, component-compliance, frontend-test-trigger | Reports what changed and which checks are now out of date |
| SubagentStart | ux-agent-context | Gives the agent its role, inputs and expected output |
| SubagentStop | ux-agent-validation, frontend-review-gate | Checks the output against its schema and records failures |
| PreCompact | ux-context-preservation | Asks for open findings and approvals to be kept in the summary |
| Stop | ux-completion-gate, frontend-completion-gate, ux-task-gate, frontend-acceptance-gate | Checks completion claims, at most twice for the same problem. Never blocks a pause for a person |

TaskCompleted runs the same check where it is available. It is not relied on, because it rarely fires on current models.

- **Cost:** about 82 ms per hook call on the test machine.
- **Failure:** if the hook crashes or Node is missing, work continues and the CI check catches the gap. Failing closed would
  block edits in every project on that machine.
- **Unknown UI files** are allowed and reported.
- **Shell commands** can bypass edit checks, so hashes are compared again at every checkpoint and in CI.
- Hooks make no network calls and install nothing.

## 8. Skills

Skill sources are in the selection matrix. Each skill checks its input first and stops with a clear message if something is
missing.

| Skill | Main input | Output |
|---|---|---|
| using-ux-superpowers | Request, project state | Chosen workflow and next step |
| ux-brief | PRD, stories or request | `brief.md`, requirement IDs |
| ux-research | Supplied data or a research question | `research.md`, each item marked observed, supplied, assumed or simulated |
| ux-blueprint | Brief | `blueprint.md`, `screens.json` |
| information-architecture | Blueprint | `ia.json`, navigation and content structure |
| user-flow-design | Stories, screens | `flows.json`, Mermaid generated from it |
| interaction-design | Flows, screens | State matrix for every screen |
| wireframe-design | Flows, states | Wireframe per screen |
| ux-writing | Screens, states, personality | `copy.json` with string IDs, voice rules |
| design-system | Existing code or approved direction | `tokens.json`, `components.json` |
| visual-design | Brief, wireframes, taste brief | `personality.md`, compared directions and a recorded choice |
| prototype-design | Wireframes, copy, tokens | Prototype manifest with hashes |
| ux-critique | Frozen design version | Findings with severity and evidence |
| accessibility-review | Design or running app | Status for each WCAG 2.2 AA criterion |
| usability-testing | Flows, prototype | Test plan and results, real or simulated |
| ux-handoff | Approved design | `handoff.json` and `handoff.md` |
| ux-verification | Handoff, running app | Verification record |
| frontend-architecture | Codebase, requirements | `frontend-architecture.md` |
| component-development | Component contract | Component, tests |
| design-to-code | Approved prototype, component map | Implementation, list of deviations |
| client-state-management | Architecture, API contract | State design and code |
| api-integration | API contract | Typed client, mocks, contract tests |
| frontend-performance | Budget, running app | Measurements before and after |
| frontend-testing | Acceptance criteria | Tests linked to criteria |

**Visibility.** Claude Code may not show all 24 descriptions when many plugins are installed. The entry skill names every other
skill, and the prompt hook suggests the right one. Descriptions stay under 200 characters.

### Look and personality

Generic interfaces come from missing direction, so direction is collected first and checked later. This applies to new
products, redesigns and new visual patterns. Ordinary features inherit the result.

1. **Taste brief.** The person names three to five products they like, one or two they dislike, and any brand rules. Designs
   use real content. Placeholder text and invented figures are not accepted.
2. **Personality.** Three traits, each with what it is and what it is not, for example "direct, not blunt". Each trait must
   say how it shows in at least three of these: type, color, shape, density, motion, imagery, wording and behavior. A trait that
   changes nothing on screen is removed.
3. **One signature element.** Something people would remember, such as a way of showing data, a type treatment or a
   transition. One is enough.
4. **Volume by moment.** Personality is louder in onboarding, empty states and success. It is quiet in errors, payments, dense
   tables and destructive actions. It never reduces accessibility, and motion respects the reduced-motion setting.
5. **Three directions.** They express the same personality through different typography, density and layout, not only color.
   Each is shown on the hardest real screen. The person chooses or combines.
6. **Lock.** The choice becomes tokens, components and voice rules. An existing approved brand or design system always wins.

**Checks**

| Check | Done by | Result |
|---|---|---|
| Default fonts and palettes, values outside the system, too many text sizes, poor contrast | Script | Finding |
| Logo swap: with the logo hidden, could this be any other product? | Independent critic, from screenshots | A generic result returns the design |
| Blind trait match: which traits do these screens express? The critic answers before seeing `personality.md` | Independent critic | A mismatch returns the design |
| Does it look good, and does it feel like us? | The person, at checkpoint 2 | Signature |
| Our screens against plain Claude's, unlabeled | People, before a release | If ours do not clearly win, the skill is changed or cut |

Avoiding known AI patterns is not a style. A design can pass every script check and still be dull, which is why the critic and
the person decide.

## 9. Agents

| Agent | Role | Can edit files | Can run commands |
|---|---|---|---|
| ux-researcher | Research and synthesis | Yes | No |
| ux-architect | Brief, blueprint, structure, flows | Yes | No |
| ui-designer | Personality, visual direction, system, prototype | Yes | No |
| ux-content-designer | Copy | Yes | No |
| ux-reviewer | Critique and usability evaluation | **No** | No |
| ux-qa | Accessibility and verification | **No** | Yes |
| frontend-architect | Architecture and contracts | Yes | No |
| frontend-developer | Implementation | Yes | Yes |
| frontend-reviewer | Independent review | **No** | No |
| frontend-qa | Tests and release evidence | Tests only | Yes |

- Each agent loads only its own skills.
- **Independence is checked:** a review does not count if the reviewer also produced the work. Reviewers start with a fresh
  context, and their verdict is tied to a content hash. An edit made through the shell has no reliable author, so the review is
  marked "independence unverified".
- "Tests only" and "cannot edit" are working rules. An agent with command access can still write files, which hashes will show.

## 10. Claude Design

Claude Design runs as a template for Claude artifacts. It has no version history and no approval feature, so both are ours.

1. We write a request record and a complete prompt, with our screen IDs as artboard names.
2. Claude Design creates the design. In the manual route, a person pastes the prompt and returns a link, export or screenshots.
3. We store the result in the repository with its hash and match artboards to screens. Gaps are listed.
4. Review and approval refer to the stored copy, never the link.

Both routes write the same records, so a project can switch between them. Screenshots alone leave token, semantic and
interaction checks open. Unattended runs use stored files, because artifacts are off by default there. Text inside a returned
design is treated as data, never as instructions.

## 11. Framework profiles and verification

One folder per framework, loaded only when detected: a short overview, then separate files for components, state, testing and
the rest. Detection is a script that reads each project folder.

| Priority | Profiles |
|---|---|
| P0 | React, Next.js, .NET MAUI |
| P1 | Angular, Vue, WPF |
| P2 | Avalonia, React Native, Flutter, SwiftUI, Jetpack Compose |

- **Web:** the project's own Playwright and axe-core. We never install them. If they are missing, the result is "not run,
  blocked", with a command for a person to approve.
- **Native:** separate adapters. A platform that cannot be tested on the current machine is "not verified", never "passed".
- **Results come from tool reports,** not from exit codes or an agent's statement.
- **Versions and security** are checked against live advisories when the user allows network access, with the date shown.

## 12. Repository, testing and roadmap

```text
.claude-plugin/       plugin.json (lists the three skill folders), marketplace.json
skills/orchestration/ skills/ux/ skills/frontend/
agents/  hooks/  scripts/  schemas/  templates/  references/  config/
providers/claude-design/  providers/manual/
profiles/             one folder per framework
playbooks/            greenfield, new feature, redesign, audit
tests/  evals/  examples/  docs/
```

`playbooks/` replaces the spec's `workflows/`, a name Claude Code reserves for its own scripts.

**Testing**

- **Every commit, free:** unit, schema, state, concurrency and hook tests on Windows, macOS and Linux. Hooks run against the
  real Claude Code with a scripted stand-in for the model. A test counts the loaded skills, because validation does not.
- **Before a release, paid:** 15 merged scenarios and 4 bypass attempts, each run several times.
- **Per skill, paid:** the seven planned skill comparisons and one of the whole plugin against plain Claude. Visual design is
  judged by people who do not know which version they are looking at.

**Roadmap.** Each milestone is usable by itself and gets its own implementation plan.

| Milestone | Content |
|---|---|
| 1. Core | State, command line, approval, hooks, CI check, entry skill |
| 2. UX module | The 16 UX skills and 6 agents, Claude Design and manual providers, web verification |
| 3. Frontend module | 7 skills, 4 agents, React and Next.js profiles |
| 4. .NET MAUI | Profile and native verification adapters |
| 5. P1 profiles | Angular, Vue, WPF |
| 6. P2 profiles and other runtimes | Remaining profiles, then Codex and GitHub Copilot CLI |

The core and command line do not depend on Claude, which is what makes milestone 6 and an external orchestrator possible.
Orchestrators read `ux status --json` and an event log. Timeouts and escalation wait until one exists to test against.

**Requirements:** Claude Code 2.1.334 or later, and Node on the PATH. The oldest supported Node version will be set by the test
matrix; the experiments used Node 22.

## 13. Decisions

| | Decision | Recommendation |
|---|---|---|
| 1 | Show four checkpoints and keep the 14 gates internal | Yes. Fewer interruptions, same checks |
| 2 | Run independent reviews before the design signature | Yes. Otherwise a critical finding cancels a signature just given |
| 3 | Code changes invalidate test evidence, not design approval | Yes. The two specs conflict here |
| 4 | Warn by default. Teams can switch to blocking | Yes. Blocking on day one would stop work in existing projects |
| 5 | Treat local approval as a record, and use CI with pull request approval where proof is needed | Yes. Nothing on a developer's own machine can prove it |
| 6 | Rename `design-handoff` to `ux-handoff` | Yes. Product Superpowers already has a `design-handoff` |
| 7 | Build in the milestone order above, starting with the core | Yes |
| 8 | Open-source license for this plugin | MIT, with the Apache-2.0 parts and other notices listed separately |
| 9 | Budget for paid evaluations | **Open.** Not needed for milestone 1. Decide before milestone 2 |

## 14. Known risks

- **A skill may not beat plain Claude.** gstack found this with its own design review. We measure first and cut what does not
  help.
- **Claude Design is changing quickly.** All its details stay inside one adapter, and the manual route always works.
- **Too much process.** Bug fixes, refactors and backend work skip most of it. Checkpoints are few by design.
- **Upstream sources change.** Adapted text is pinned to a reviewed commit and does not update by itself.
- **Not yet tested:** macOS and Linux behavior, network drives, whether real models follow the hook messages, and whether a
  scheduled task or nested session can trigger the approval command.
