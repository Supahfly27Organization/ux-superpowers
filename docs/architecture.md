# Architecture

> **Status: approved by the project owner on 2026-12-28,** with recommendations 1 to 8 in section 13. Milestones 1 to 3
> are built: the core, the UX module and the frontend module. What the [roadmap](#12-repository-testing-and-roadmap) names under
> "Later" is still a plan. The evidence is in [upstream research](upstream-research.md) and the [skill selection matrix](skill-selection-matrix.md).
> [Section 13](#13-decisions) lists the decisions of the owner. Those made during the build are in
> [decisions.md](../spec/decisions.md#d4-decisions-made-while-building-milestone-1-2026-12-28).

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
- On planted-defect tests, the plugin performs better than Claude without it. Any skill that does not is cut or reworked. **Not shown so far:**
  see the [results](../evals/results/README.md).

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
    V["Verification:<br/>web"]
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
- **What Claude reads about it** is [the order](../skills/orchestration/using-ux-superpowers/references/other-frameworks.md): who leads when,
  and what nobody asks twice.
- **Conflicts** between workflows are reported, never resolved silently. We do not modify either plugin.

## 4. State

**Gate status is computed, not stored.** Each approval records hashes of what was approved. If that content changes by any
route, including another editor or a git merge, the approval no longer matches.

```text
docs/ux-superpowers/                 committed
  config.json                        policy and UI folders
  project/                           personality, tokens, components and the page with both, frontend architecture, own decisions/
  features/<feature>/                brief, blueprint, flows, screens, copy, handoff
    decisions/                       one file per approval, rejection or waiver
    evidence/                        one file per test or review result
    findings/
    prototype/ wireframes/ design-requests/ accessibility/ usability/   as the work needs them
.ux-superpowers/                     local, ignored by git, safe to delete
  events/  requests/  sessions/
```

Deleting the local folder loses the open approval requests and the log of who wrote what, so later reviews of existing work
count as unverified.

- **One file per decision.** In our test, 24 processes made 1,800 writes with none lost. A single shared state file lost
  1,721 of 1,800 without a lock, and conflicted when two branches approved different features.
- **JSON and Markdown only.** YAML would need a parser, and the plugin may not install dependencies.
- **IDs** such as `SCR-payment-k7q2` include random characters, so branches cannot allocate the same one.
- **A material change** is any change to a field that the schema does not mark as editorial. No model decides this.
- **Invalidation stops early.** Only direct dependents need review. Later items wait, and clear themselves if nothing they
  use changed. A change in something that a later checkpoint signs does not reopen an item of an earlier one.
- **Code changes invalidate test evidence, not the design approval.** A change in a file that a
  component contract lists also ends a waiver of checkpoint 4. If code and design differ, that is a finding or a design change
  request.

**Traceability:** requirement → story → flow → screen → component → acceptance criterion → production component → test →
evidence. The first release needs requirement, screen or flow, acceptance criterion, component file and evidence. Stories and API
contracts can be recorded and are approved with the rest, but no rule asks for them yet. Tasks are not
recorded: they belong to the plan of whoever builds.

## 5. Gates and checkpoints

All 14 gates from the specs exist internally. People see four checkpoints for each feature. A new product has one more before
them, for its brief. The shared files in `project/` have one of their own, `foundation` (F0), which a person signs.

| Checkpoint | Gates | Passes when | Signature |
|---|---|---|---|
| **Brief**, only for a new product | G1 | The brief is written. Research, if there is any, is signed with it | Human by default |
| **1. Structure** | G0, G1, G2 | Requirements accepted; brief and blueprint written; every required state covered. Flows and wireframes are signed with it, but only `ux lint` asks for a wireframe | Human by default |
| **2. Design** | G4, then G3 | Independent reviews done, no open critical finding, prototype stored with its hash. Whether the personality shows is for the reviewer and the person to judge | Human by default |
| **3. Handoff** | G5, F0, F1 | Every requirement has a testable criterion; every screen has a component. With the module `frontend` also: a component in the code (`PCMP`) and an approved frontend architecture. Faults in component and API contracts are named by `ux lint` and block nothing | Policy: an agent by default |
| **4. Verified** | F2, F3, F4, F5 and G6, F6 | Build and tests pass, frontend review done, interface matches the approved design | Computed. The CI check can ask for an approving review |

- **The core checks what the files can show:** that the documents, screens, prototype, criteria and contracts exist, are
  linked and have current results, and that every screen says something about each of ten states. Wireframes, navigation,
  texts and the personality can be recorded and are signed with their checkpoint, but no checkpoint asks for them. Only `ux lint`
  asks for a wireframe of each screen, and for the page `system.html` that shows the shared tokens and components.
- **`ux lint` looks for mistakes in what the files say.** Each rule is one file in `scripts/lib/lint/`, see
  [rules for ux lint](lint-rules.md). Its errors are shown to whoever signs and block nothing, except the states,
  which `structure` checks too.
- **A new rule reopens nothing that is signed.** What has to be there before the next signature, such as a wireframe, is an error at once,
  also for older features. A new field that would change a signed node, such as `behavior`, gets only a note while it is missing as a whole,
  and errors once somebody has begun it. A gap in the chain from a requirement to its test is a note while the handoff is signed as it
  stands. An audit or a fix is never asked for what is missing.
- **`ux render` writes pages for people,** `flows.md` and `handoff.md`, from the JSON files. No approval covers them.
  `ux render project` writes the tokens onto `system.html`. That page is signed with the foundation.
- **`ux design` writes a request for a design made outside the terminal, and stores what comes back** as a revision with hashes. It approves
  nothing: a revision counts once a `PROTO` node lists its files. See [Claude Design](claude-design-integration.md).
- **The brief of a new product is signed before the structure,** so that nobody designs for a goal that was not agreed. In a
  feature or redesign, the brief is signed with the structure.
- **G6 and F5 are the same check** and share one record.
- **Reviews come before the design signature,** so the person signing sees them and all open findings in the request. A person
  can sign earlier, but the checkpoint passes only with the reviews.
- **Rejection** needs a reason. It lasts until the content changes, or until a person approves the same content after all.
  A change of the type of work does not end it.
- **Waivers** need a human, a reason, a checkpoint and an expiry date. A waiver covers everything open in its checkpoint, and
  the request names each critical finding. It ends early when the content or the type of work changes, or a new critical
  finding is recorded.
- **More rules** that the build added are in
  [decisions.md](../spec/decisions.md#d4-decisions-made-while-building-milestone-1-2026-12-28).

| Type of work | Checkpoints |
|---|---|
| Greenfield | The brief, then all four |
| Redesign | All four. It starts from an audit |
| New feature | All four. The design system is reused, and visual work covers only what is new |
| Bug fix, refactor | Only checkpoint 4, and there only the tests. The check against the design is added for affected approved components. The CI check refuses new UI files and changes to approved items |
| Audit | None. Produces findings and changes nothing |
| Backend only | None |
| Emergency fix | Only checkpoint 4. A person can sign an exception with a reason and an end date, and the missing checks stay owed. Without one, the CI check treats it like a bug fix |

## 6. Human approval

1. A checkpoint is ready, and Claude shows what is to be approved and a short request code. The code works once, for 72 hours,
   and only while the content, the missing points and the open critical findings stay the same.
2. The person types `/ux-superpowers:approve <code>`.
3. A hook that fires only for typed commands records the decision and hashes. Claude cannot call this command.

The command line always records its caller as an agent. "Looks good" in chat does not count as approval.

**This is a record, not proof.** A program running under the same account can imitate a person or edit the files. One that
starts Claude Code with the approval command is recorded as a person. Projects that need assurance turn on the CI check
together with a protected pull request approval.

## 7. Hooks

The 20 hooks in the specs become one small Node program registered on nine events. [hooks.md](hooks.md) describes each one.

| Event | Covers from the specs | Behavior |
|---|---|---|
| SessionStart | ux-bootstrap, restoring after compaction, frontend-stack-discovery | Adds at most 2,000 characters of current state, with one line about the clients. Silent where there is no UX project |
| UserPromptSubmit | ux-task-router | Suggests a workflow for clearly worded requests and misses many others. Silent for backend tasks |
| UserPromptExpansion | Human approval | Records a typed approval or rejection |
| PreToolUse | ux-implementation-gate, design-system-protection, approved-design-contract, ux-release-gate, frontend-pr-gate | Checks UI edits, protected files, and commands that open or merge a pull request or publish a release |
| PostToolUse | ux-artifact-tracker, ux-change-detector, component-compliance, frontend-test-trigger | Logs who changed what, and reports which checks are now out of date and the lint errors in a component |
| SubagentStart | ux-agent-context, in part | Logs that the agent exists, so that a reviewer can be told from an invented name. Role, inputs and expected output are in the files of the agents |
| SubagentStop | ux-agent-validation, frontend-review-gate, in part | Asks a reviewer once for a missing verdict. Silent in auto mode, where it is not known whether the hook gets the report |
| PreCompact | ux-context-preservation | Asks for the names of open features, critical findings and approval requests to be kept in the summary |
| Stop | ux-completion-gate, frontend-completion-gate, ux-task-gate, frontend-acceptance-gate | Checks completion claims. In `block` it holds Claude back at most twice for the same state and three times per feature and session. Never blocks a pause for a person |

TaskCompleted is not used, because it rarely fires on current models.

- **Modes:** `warn` is the default and gives notes, `block` refuses, and `off` stops the checks of edits and release
  commands. The session overview and the note about outdated evidence stay. Edits of records and of the local folder are
  refused in every mode.
- **UI files** are those that `ui.include` in the configuration names. The list starts empty, and then no UI file is checked.
- **Cost:** 90 to 165 ms per hook call in a small project on the test machine. In the largest one tried up to 0.8 s as a median, and
  about 2 s, worked out from two measurements, for an edit of a file that 50 features list. See [hooks](hooks.md#what-it-costs-in-time).
- **Failure:** if the hook crashes or Node is missing, work continues and the CI check catches the gap. Failing closed would
  block edits in every project on that machine.
- **Unknown UI files** are allowed and reported. They are refused only when `enforcement` and `ui.unknown` are both `block`.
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
| ux-blueprint | Brief | `blueprint.md`, and the screens with roles and priority in `screens.json` |
| information-architecture | Blueprint | `navigation.json`: menus and ways to each screen, by role, and whether there is a search |
| user-flow-design | Stories, screens | `flows.json`. `ux render` writes `flows.md` with Mermaid from it |
| interaction-design | Flows, screens | Ten states and the `behavior` of every screen in `screens.json`: focus, keyboard, feedback, undo, and what a narrow, a medium and a wide window are for |
| wireframe-design | Screens with states and behavior. In a new product, the chosen direction | A grey HTML page for each screen, in a narrow and a wide window, and `wireframes.json` |
| ux-writing | Screens, states, personality | `copy.json` with string IDs, voice rules |
| design-system | Existing code or approved direction | `tokens.json`, `components.json`, and `system.html`, the page that shows both |
| visual-design | Brief, screens with states and behavior, taste brief | `personality.md`, compared directions, a recorded choice, and its arrangement in `behavior.responsive` of the screens |
| prototype-design | Wireframes, copy, tokens, the page `system.html`, the existing interface | The prototype in `prototype/`, and `prototype.json` |
| ux-critique | Frozen design version | Findings with severity and evidence |
| accessibility-review | Design or running app | Status for each WCAG 2.2 AA criterion |
| usability-testing | Flows, prototype | Test plan and results, real or simulated |
| ux-handoff | Approved design | `handoff.json` and `handoff-notes.md`. `ux render` writes `handoff.md` from both |
| ux-verification | Handoff, running app | Verification record |
| frontend-architecture | Codebase, requirements | `frontend-architecture.md` |
| component-development | Component contract | Component, tests |
| design-to-code | Approved prototype, component map | Implementation, list of deviations |
| client-state-management | Architecture, API contract | State design and code |
| api-integration | API contract | Typed client, mocks, contract tests |
| frontend-performance | Budget, running app | Measurements before and after |
| frontend-testing | Acceptance criteria | Tests linked to criteria |

**Visibility.** Claude Code may not show all 24 descriptions when many plugins are installed. The entry skill names every
other skill, every agent and the playbooks, `ux status` names the skill for the next step, and the prompt hook suggests the entry
skill for clearly worded requests. A description stays within 200 characters, and all 24 together within 4,800.

### Playbooks

A playbook in `playbooks/` gives the order of the skills for one kind of work: who does each step, what comes out and where a person
signs. The entry skill links to all four, and Claude reads the one it needs.

| Playbook | Type | In short |
|---|---|---|
| [New product](../playbooks/greenfield.md) | `greenfield` | Cut into parts. The first part is drafted, the look is chosen on its hardest screen, the wireframes draw the chosen arrangement, then `foundation` and `structure` are signed |
| [Feature](../playbooks/new-feature.md) | `feature` | Also each later part of a new product. The look is not chosen again. A small one is done in three blocks of work, with new agents for the reviews |
| [Redesign](../playbooks/redesign.md) | `redesign` | Starts with an audit |
| [Audit](../playbooks/audit.md) | `audit` | Findings only. It changes nothing |

A bug fix, a refactoring and an emergency have none: the entry skill says all that they need. No gate knows a playbook. A gate asks
for what has to be there, and `ux status` names what a playbook has and no gate asks for, such as flows, wireframes and texts.

### Look and personality

Generic interfaces come from missing direction, so direction is collected first and checked later. This applies to new
products, redesigns and new visual patterns. Ordinary features inherit the result.

1. **Taste brief.** The person names three to five products they like, one or two they dislike, and any brand rules. Designs
   use real content. Placeholder text and invented figures are not accepted.
2. **Personality.** Three traits, each with what it is and what it is not, for example "direct, not blunt". Each has a sign
   that is seen in a still picture.
3. **One signature element.** Something people would remember, such as a way of showing data, a type treatment or a
   transition. One is enough.
4. **Volume by moment.** Personality is louder in onboarding, empty states and success. It is quiet in errors, payments, dense
   tables and destructive actions. It never reduces accessibility, and motion respects the reduced-motion setting.
5. **Three directions, before any wireframe.** Each arranges the hardest real screen in its own way, within the same limit
   of what is in sight. Two come from the skill. One is drawn freely, by a new agent that gets the brief, the taste and
   the facts, and no traits, skill or rule about looks. Color has a job from the start: the colors of the subject lead,
   and kinds that people have to tell apart differ in color. How much picture the two from the skill get follows the
   person's taste, then what people do with the things on the screen: facts lead where they compare, follow or answer
   them, the thing itself where they choose, make or arrange them. The three are shown in an order drawn by lot, as 1, 2
   and 3. The person chooses or combines, and hears afterwards which one was drawn freely. A mix is drawn and shown again.
   A new product with a brand skips this and goes on with `design-system`. Without a person the choice stays open, or is
   marked as made by an agent.
6. **Then the arrangement.** The choice writes where things stand on the drawn screen into `behavior.responsive`, and the
   wireframes draw it. `wireframe-design` derives the other screens and windows from it, decides for each how much picture
   it gets, and the person sees them before signing. A feature inside an existing look keeps the old order: behavior with
   its arrangement, then wireframes.
7. **Lock.** The choice becomes tokens, components and voice rules. An existing approved brand or design system always wins.

**Checks**

| Check | Done by | Result |
|---|---|---|
| Default fonts and palettes, values outside the system, too many text sizes, poor contrast | Script | An error or a note of `ux lint` |
| Logo swap: with the logo hidden, could this be any other product? | Independent critic, from screenshots | A generic result returns the design |
| Blind trait match: which traits do these screens express? The critic answers before seeing `personality.md` | Independent critic | A mismatch returns the design |
| Blind look at the three directions, before the person sees them: what would you do first, what did you have to work out, which would you rather work with? | A new agent that knows nothing, in `visual-design` | One correction, then the person chooses |
| Does it look good, and does it feel like us? | The person, at checkpoint 2 | Signature |
| Our screens against plain Claude's, unlabeled | People, before a release | If ours do not clearly win, the skill is changed or cut |

Avoiding known AI patterns is not a style. A design can pass every script check and still be dull, which is why the critic and
the person decide.

## 9. Agents

| Agent | Role | Can edit files | Can run commands |
|---|---|---|---|
| ux-researcher | Research and synthesis | Yes | No |
| ux-architect | Brief, blueprint, structure, flows, behavior, wireframes | Yes | No |
| ui-designer | Personality, visual direction, system, prototype | Yes | No |
| ux-content-designer | Copy | Yes | No |
| ux-reviewer | Critique and usability evaluation | **No** | No |
| ux-qa | Accessibility and verification | **No** | Yes |
| frontend-architect | Architecture and contracts | Yes | No |
| frontend-developer | Implementation | Yes | Yes |
| frontend-reviewer | Independent review | **No** | No |
| frontend-qa | Tests and release evidence | Tests only | Yes |

- Each agent loads only its own skills.
- **Independence is checked:** a review is refused if the log knows the reviewer as an author of any version of the work. Reviewers start with a fresh
  context, and their verdict is tied to a content hash. The review is marked "independence unverified" when no
  agent ID is given or the log does not know it, or when the content was changed unseen, as through a shell. Such a review still counts, and the approval
  request shows the mark.
- **Reviews end:** after the third failed review of the same kind in a row, a person decides how to go on. `ux evidence` says so. See the
  [rule](../skills/orchestration/using-ux-superpowers/references/review-rounds.md).
- "Tests only" and "cannot edit" are working rules. An agent with command access can still write files, which hashes will show.

## 10. Claude Design

Claude Design runs as a template for Claude artifacts. It has no version history and no approval feature, so both are ours.

1. We write a request record and a complete prompt, with our screen IDs as artboard names.
2. Claude Design creates the design. In the manual route, a person pastes the prompt and returns files: pages or pictures.
3. We store the result in the repository with its hash and match artboards to screens. Gaps are listed.
4. Review and approval refer to the stored copy, never the link.

Both routes write the same records, so a project can switch between them. Screenshots alone leave token, semantic and
interaction checks open. Unattended runs use stored files, because artifacts are off by default there. Text inside a returned
design is treated as data, never as instructions.

## 11. Framework profiles and verification

One folder per framework, loaded only when detected: a short overview, then separate files for components, state, testing and
the rest. Detection is a script that reads each project folder.

`ux stack` runs it (`scripts/lib/stack.cjs`), and a shorter search runs when a session starts. It reads `package.json` files,
follows no link out of the project and starts nothing. It keeps the range in `package.json` apart from the installed version.

| Priority | Profiles |
|---|---|
| First | React with TypeScript and Vite |
| When a project needs it | Next.js, Angular, Vue, Avalonia, React Native, Flutter, SwiftUI, Jetpack Compose |

- **Web:** the project's own Playwright and axe-core. We never install them. If they are missing, the result is "not run,
  blocked", with a command for a person to approve.
- **Native,** not built yet: separate adapters. A platform that cannot be tested on the current machine is "not verified", never "passed".
- **Results come from tool reports,** not from an agent's statement. For Vitest and Jest the exit code counts too: their reports hide
  some errors.
- **Known security holes** are not checked by the plugin. The profile for React with Vite names `npm audit`.

## 12. Repository, testing and roadmap

```text
.claude-plugin/       plugin.json (lists each skill folder), marketplace.json
skills/orchestration/ skills/ux/ skills/frontend/
agents/  commands/  hooks/  scripts/  schemas/  references/  spec/
providers/claude-design/  providers/manual/
profiles/             one folder per framework
playbooks/            greenfield, new feature, redesign, audit
tests/  evals/  examples/  docs/
```

`playbooks/` replaces the spec's `workflows/`, a name Claude Code reserves for its own scripts.

**Testing**

- **Every commit, free:** unit, schema, state, concurrency and hook tests on Windows, macOS and Linux. A test counts the skills,
  because validation does not.
- **By hand, free:** `npm run test:live` runs the plugin in the real Claude Code with a scripted stand-in for the model. It
  needs an installed Claude Code, so it is not part of CI.
- **By hand, with model runs:** `evals/` holds two comparisons of a skill with plain Claude (`ux-critique`, `design-to-code`), one of the whole
  plugin, and 60 short requests that ask whether the right skill is found. The other comparisons, scenarios and bypass attempts that were
  planned are not built. The [results](../evals/results/README.md) say what has run.
- **Visual design** is judged by people who do not know which version they are looking at.

**Roadmap.** Each milestone is usable by itself and gets its own implementation plan.

| Milestone | Content |
|---|---|
| 1. Core | State, command line, approval, hooks, CI check, entry skill |
| 2. UX module | The 16 UX skills and 6 agents, Claude Design and manual providers, web verification |
| 3. Frontend module | 7 skills, 4 agents, profile for React with TypeScript and Vite. Built side by side with milestone 2 |
| Later, when a project needs it | Next.js, other frameworks, Codex and GitHub Copilot CLI |

.NET MAUI and WPF, once milestones 4 and 5, were dropped by the owner. See [decisions.md,
D5](../spec/decisions.md#d5-next-milestones-2026-12-28).

The core and command line do not depend on Claude, which is what makes other runtimes and an external orchestrator possible.
Orchestrators read `ux status --json` and an event log. Timeouts and escalation wait until one exists to test against.

**Requirements:** Claude Code 2.1.334 or later, and Node 22 or later on the PATH. CI runs the tests with Node 22, 24 and 26.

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
| 9 | Budget for evaluations | Decided 2026-12-28: the owner's Claude subscription only, no API key and no separate bill |

## 14. Known risks

- **A skill may not beat plain Claude.** gstack found this with its own design review. We measure first and cut what does not
  help.
- **Claude Design is changing quickly.** All its details stay inside one adapter, and the manual route always works.
- **Too much process.** Bug fixes, refactors and backend work skip most of it. Checkpoints are few by design.
- **Upstream sources change.** Adapted text is pinned to a reviewed commit and does not update by itself.
- **Not yet tested:** the plugin inside Claude Code on macOS and Linux, network drives, whether real models follow the hook
  messages, and whether a task with a fixed time can trigger the approval command. The CI check ran as a GitHub workflow on 2026-12-29.
