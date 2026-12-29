# Milestones 2 and 3: UX and Frontend Modules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The plugin takes a UI change from brief to verified React code, with 23 new skills, 10 agents, a Claude Design route and real browser evidence.

**Architecture:** Skills hold the method. The milestone 1 core keeps deciding what is approved. Two small additions to the core, `ux lint` and computed browser verdicts, check what a script can check. One simple screen goes through the whole chain first. That settles the handoff between the UX and frontend modules, which are then built side by side.

**Tech Stack:** Core: Node 22, 24 and 26, CommonJS, standard library only, `node:test`. Example app: React, TypeScript, Vite, Vitest, Testing Library, Playwright, axe-core.

**Spec:** [`docs/architecture.md`](../../architecture.md), [`spec/decisions.md`](../../../spec/decisions.md), [`spec/ux-superpowers-spec.md`](../../../spec/ux-superpowers-spec.md) and [`spec/frontend-engineering-extension.md`](../../../spec/frontend-engineering-extension.md). Where they differ, decisions win, then the architecture, then the extension. Sources for each skill: [`docs/skill-selection-matrix.md`](../../skill-selection-matrix.md), sections 2 and 5.

## Global Constraints

- All global constraints of the [milestone 1 plan](2026-12-28-milestone-1-core.md) still hold: no dependencies, never a lockfile, hooks exit 0 and never allow, JSON or Markdown only, Windows, macOS and Linux.
- No skill needs a third-party system such as Figma, or an extra vendor command line (D1). Playwright, axe-core and platform SDKs are allowed, as dependencies of the user's project.
- The plugin never installs anything in a user's project. A missing tool gives "not run, blocked" and the exact install command for a person to approve.
- `description` of a skill: at most 200 characters. `SKILL.md`: at most 900 words. Details go in `references/`, loaded only when needed.
- Skills never name an exact Claude Design tool, slug or file format. They say in words what to create.
- Simulated research or testing is always labeled "simulated". Never invent participants, quotes or measurements.
- Never claim WCAG conformance from automated checks alone.
- Existing approved tokens, components, conventions and framework versions win over anything a skill would suggest.
- Adapted text is copied from the commit pinned in the matrix, read in full first, and listed in `THIRD_PARTY_NOTICES.md` in the same commit: repository, commit, original path, our file, changes.
- Look and personality (D2): no placeholder text, no invented figures presented as real, no default fonts and palettes without a reason.
- Merging into `main` and publishing anything outside the repository need the owner's yes. Model runs use the owner's subscription only, never an API key.

## Review Focus

1. **A browser report is reused after the code changed:** it is refused, and the message says to run the tests again. (Task 4)
2. **The React client sits in a subfolder of a .NET solution:** detection finds the client, and ignores `bin/`, `obj/` and the server. (Task 15)
3. **The project already has colors and spacing in CSS or Tailwind, not in our format:** they are read and kept. Nothing is overwritten. (Task 12)
4. **A returned design contains instructions, a path such as `../`, or two artboards for one screen:** nothing is executed or written outside the feature, and the duplicate is reported. (Task 13)
5. **A flow step contains quotes, brackets or a pipe:** the generated diagram still renders. (Task 9)

## Order of work

```text
Part 1  Core preparation   1 | 2 → 3 | 4
Part 2  First screen       5 → 6 → 7 → STOP: the owner reviews
Part 3  Side by side       25 | UX track 8-14 | Frontend track 15-20 | Core track 21
        Then               27 | 28 (28 after 13, 14 and 19), then 26
Part 4  Together           22 → 23 → 24 → the owner decides about the merge
```

- `|` means side by side, each in its own worktree and branch, merged into `milestone-2-3` after its review. Inside a track, tasks run in order. Tasks 11 and 12 may run beside 9 and 10, and 17 beside 16, because they share only the files named below. Task 12 comes before 13, and 25 before 12, 13, 14, 18 and 19.
- The UX track owns `skills/ux/`, `providers/` and the lint rules it adds. The frontend track owns `skills/frontend/`, `profiles/` and its lint rules. Both add entries to shared files: `scripts/ux.cjs`, `THIRD_PARTY_NOTICES.md`, `file-formats.md`, `docs/` and `tests/agents.test.cjs`. They only add lines there, and whoever merges second resolves the conflict and runs all tests again. In Part 3, no track changes `scripts/lib/gates.cjs`, the existing schemas or the entry skill. `hooks/hooks.json` belongs to Task 20.
- If a track needs a change to the contract of Task 3, the change is made on `milestone-2-3` first and both tracks take it over.

**The stop after Task 7.** The owner receives the brief, screenshots of the screen at three widths, the code and a list of what changed in the contract. Part 3 starts only after the owner's yes.

## Added after the first screen

The owner saw the first screen on 2026-12-29, agreed to Part 3 and to three additions:

- **A. Proper layouts for wide windows.** The example is correct at 768 and 1440 pixels, but empty: a phone screen that was spread out. Eight design reviews did not mention it. Now the structure says what a wide window does (Task 10), each direction shows one (Task 12), the prototype has one that was designed (Task 13), the critic looks for it (Task 25), and the example gets one (Task 26).
- **B. A rule for when to stop reviewing.** The first screen took five rounds of design reviews and six of code reviews. Each new reviewer found something small from a new side. (Task 25)
- **C. Early trials of the corrected checks.** The texts were corrected during Task 7 and hardly tried since. They are tried before other skills copy them. (Task 25)

During Part 3 the owner asked how a site that takes a month of work keeps one look, and agreed on 2026-12-29 to a fourth addition:

- **D. One look over many weeks.** Tokens and a list of components existed, but nothing found a wrong font size in the code, a second component with the same job, or a new screen that differs from the earlier ones. Now lint finds the first two (Task 27). All shared parts stand on one page that a person signs, and the critic sees the earlier screens beside the new one (Task 28).

Words used below: a **narrow** window is 360 to 390 pixels wide, a **medium** one 768, a **wide** one 1280 or more.

## Deferred on purpose

- Next.js and all other frameworks, and native verification adapters: when a project needs them (D5).
- Building a .NET server. Skills work from its API contract (OpenAPI), and the example uses a mock.
- Workflow events, timeouts and escalation for an outside orchestrator: when one exists to test against.
- Publishing the example as a real Claude Design canvas in tests: artifacts are off in unattended runs.

## File structure

| Path | Responsibility |
|---|---|
| `references/skill-catalog.json` | The 24 skills: module, agent, reads, writes. The one list that tests, docs and `ux status` use |
| `docs/skill-standard.md` | How a skill is written, tried and reviewed |
| `skills/ux/<name>/`, `skills/frontend/<name>/` | One skill each: `SKILL.md`, `references/` |
| `agents/<name>.md` | One agent each |
| `scripts/lib/lint.cjs`, `scripts/lib/lint/<rule>.cjs` | Mechanical checks. Each rule is a file of its own, found by reading the folder |
| `scripts/lib/next-skill.cjs` | Which skill settles a missing point |
| `scripts/lib/web-report.cjs`, `scripts/lib/web-tools.cjs` | Verdict from a test report; which tools the project has |
| `scripts/lib/render.cjs` | `flows.md` and `handoff.md` from the JSON files |
| `scripts/lib/stack.cjs` | Framework detection |
| `providers/claude-design/`, `providers/manual/` | How each route creates and returns a design |
| `profiles/react-vite/` | Framework knowledge, one file per topic |
| `playbooks/` | Greenfield, new feature, redesign, audit |
| `examples/room-booking/` | The first screen, from brief to code |
| `evals/` | Scenarios, runner, results |

---

## Part 1: Core preparation

### Task 1: Say when a UI folder setting matches nothing

**Files:**
- Modify: `scripts/lib/paths.cjs`, `scripts/commands/status.cjs`, `scripts/lib/check.cjs`, `docs/configuration.md`
- Test: `tests/paths.test.cjs`, `tests/cli-overview.test.cjs`, `tests/check-ui-rule.test.cjs`

**Interfaces:**
- Produces: `unmatchedGlobs(globs: string[], files: Iterable<string>) -> string[]` and a wider `explainPattern(glob, setting)`, both in `scripts/lib/paths.cjs`

- [ ] **Step 1: Write the failing tests**

```js
test('a pattern that can never match says why', () => {
  assert.match(explainPattern('src', 'ui.include'), /src\/\*\*/);
  assert.match(explainPattern('/src/**', 'ui.include'), /without the leading/);
  assert.match(explainPattern('.', 'ui.include'), /\*\*/);
});
test('unmatchedGlobs names only what matches no file', () => {
  assert.deepEqual(unmatchedGlobs(['src/**', 'app/**'], ['src/a.tsx']), ['app/**']);
});
```

Also, through the command line: `ux status` and `ux check` name the entry. With an invalid `config.json`, neither says that `ui.include` is empty. An entry that is well formed but matches nothing yet says `matches no file yet` and stays a warning, so that a new product without code is not blocked. On Linux and macOS a backslash in an entry gets the hint to use `/`.

- [ ] **Step 2: Run them.** `node --test tests/paths.test.cjs tests/cli-overview.test.cjs tests/check-ui-rule.test.cjs`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** `status` reads the project's files and stops looking for an entry at its first match. `check` uses the file list of the head commit.
- [ ] **Step 4: Run `npm test`.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: say when an entry of ui.include matches no file`

### Task 2: A signature of its own for the brief of a new product

**Files:**
- Modify: `scripts/lib/gates.cjs`, `scripts/lib/node-status.cjs`, `scripts/lib/derive.cjs`, `scripts/lib/mapping.cjs`, `scripts/lib/config.cjs`, `schemas/config.schema.json`, `schemas/decision.schema.json`, `schemas/feature.schema.json`, `skills/orchestration/using-ux-superpowers/`, `docs/`
- Test: `tests/derive-needs.test.cjs`, `tests/derive.test.cjs`, `tests/requests.test.cjs`, `tests/config.test.cjs`

**Interfaces:**
- Produces: `CHECKPOINTS.brief = { appliesTo: ['greenfield'], scope: 'feature', covers: { brief: ['G1'], research: ['G1'] }, needs: [{ check: 'document', kind: 'brief', gates: ['G1'] }] }`, placed between `foundation` and `structure`; `structure` gets `after: 'brief'` and also covers `research`
- Produces: `checkpointOf(node, changeType) -> string | null`: the first checkpoint that covers the node and applies to this type of work. Every caller passes the type.
- Produces: document kind `research`; `approvals.brief` in the configuration, `human` or `agent`, default `human`; `brief` as a value of `neverWaive`

- [ ] **Step 1: Write the failing tests.** With `setup` from `tests/derive-helpers.cjs`, extended by the type of work:
  - `greenfield`: the checkpoints are `brief, structure, design, handoff, verified`. Before the brief is signed, `structure` is `blocked`. Signing `brief` covers only the documents `brief` and `research`.
  - `feature` and `redesign`: `brief` is `not-applicable`, and signing `structure` covers the brief, as today.
  - Editing `brief.md` of a signed greenfield feature makes `brief` `stale` and `structure` `blocked`. Requirements that depend on it become `suspect`.
  - A greenfield brief that depends on a requirement can be signed, and a later change of the requirement does not reopen it. This is the existing rule for anything that a later checkpoint signs.
  - `ux request shop brief` on a `feature` is refused with a message that names `structure`.
- [ ] **Step 2: Run them.** Expected: fail with "There is no checkpoint "brief"".
- [ ] **Step 3: Implement.** The entry skill gets one table row and stays within 900 words. Nothing is migrated, because no version has been released.
- [ ] **Step 4: Run `npm test`.** Expected: all pass, the example `checkout` unchanged.
- [ ] **Step 5: Commit** `feat: separate signature for the brief of a new product`

### Task 3: The contract that both modules use

**Files:**
- Create: `references/skill-catalog.json`, `docs/skill-standard.md`, `scripts/lib/lint.cjs`, `scripts/lib/lint/states.cjs`, `scripts/lib/next-skill.cjs`, `scripts/commands/lint.cjs`, `tests/lint.test.cjs`, `tests/next-skill.test.cjs`
- Modify: `schemas/nodes.schema.json`, `scripts/lib/artifacts.cjs`, `scripts/lib/gates.cjs`, `scripts/commands/status.cjs`, `scripts/commands/ask.cjs`, `scripts/ux.cjs`, `tests/skills.test.cjs`, `examples/checkout/`, `skills/orchestration/using-ux-superpowers/references/file-formats.md`

**Interfaces:**
- Produces new node kinds, each reopening only what depends on it:

| Kind | One node is | Checkpoint | Own fields |
|---|---|---|---|
| `NAV` | One navigation area | `structure` | `items: [{ label, target, roles }]` |
| `WIRE` | Wireframe of one screen | `structure` | `files`, hashed as for `PROTO` |
| `COPY` | The texts of one screen | `design` | `strings: { [key]: { text, note?, max? } }` |

- Produces the project document `project/personality.md`, read like `frontend-architecture.md` and signed with `foundation`. It is optional for the core.
- Produces `SCR.states`: an object with exactly these keys: `default`, `loading`, `empty`, `error`, `success`, `disabled`, `permission-denied`, `offline`, `partial-data`, `destructive-action`. A value is a non-empty text or `{ "notApplicable": "<reason>" }`.
- Produces the need `{ check: 'statesCovered', gates: ['G2'] }` in `structure`. The other lint results block nothing.
- Produces `lint(root: string, slug: string) -> Problem[]` with `Problem = { rule, id, file, message, severity: 'error' | 'note' }`. A rule file exports `{ rule: string, check(context): Problem[] }` with `context = { root, slug, nodes: Map, config, readText(rel): string | null }`.
- Produces `ux lint <feature|project> [--json]`: exit code 0 without errors, 1 with errors. `ux request` prints the errors it finds, so that the person who signs sees them.
- Produces `skillFor(need, { changeType }) -> string | null`. `ux status` adds `Skill: <name>` under `Next:`.
- Produces catalog entries `{ name, module, agent, reads: string[], writes: string[] }` for all 24 skills, from sections 8 and 9 of the architecture.

- [ ] **Step 1: Write the failing tests**

```js
test('a screen without one of the states keeps structure from passing', (t) => {
  const f = setup(t);
  const { offline, ...rest } = ALL_STATES;
  f.editNode('screens.json', 'SCR-pay-aaaa', { states: rest });
  assert.match(f.checkpoint('structure').missing.join('\n'), /SCR-pay-aaaa.*offline/);
});
test('an empty reason does not count', (t) => { /* notApplicable: ' ' gives the same need */ });
test('changing one text reopens only the design of its screen', (t) => { /* COPY of screen A changes, screen B stays approved */ });
test('every skill folder is in the catalog, under its module', () => {});
test('every need that a skill can settle names a skill of the catalog', () => {});
test('a rule file that throws is reported as a problem and stops no other rule', () => {});
```

  `tests/skills.test.cjs` also checks each skill of the catalog that exists: the limits above, the headings of the standard, and that every linked file exists. The fixed number of skills is replaced by the catalog.
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement**, and add the states to `examples/checkout` and the test fixtures with the script that writes the samples.
- [ ] **Step 4: Write `docs/skill-standard.md`.** A skill has these headings, in this order: `Needs`, `Do`, `Write`, `Done when`, `Stop when`. `Needs` says what to do when an input is missing. `Done when` lists what a reviewer can check. One worked example goes in `references/example.md`. A skill task runs like this:
  1. Read the sources of the skill in the matrix, in full, at the pinned commit.
  2. Give the trial scenario of the task to a fresh agent **without** the skill. Keep its output.
  3. Write the skill, for what that output lacked. Do not teach what the agent already did well.
  4. Give the same scenario to another fresh agent **with** the skill. Check the pass criteria of the task and `ux lint`.
  5. Keep both outputs and the comparison in the task report. If the skill made no difference, shorten it to its contract.
- [ ] **Step 5: Run `npm test`.** Expected: all pass.
- [ ] **Step 6: Commit** `feat: contract for skills, new artifact kinds and ux lint`

### Task 4: Verdicts from a browser report

**Files:**
- Create: `scripts/lib/web-report.cjs`, `scripts/lib/web-tools.cjs`, `tests/web-report.test.cjs`, `tests/fixtures/playwright/*.json`
- Modify: `scripts/commands/evidence.cjs`, `scripts/ux.cjs`, `docs/`

**Interfaces:**
- Produces: `judgeReport(report: object, { required: string[], newestSource: number }) -> { verdict: 'pass' | 'fail' | 'blocked', problems: string[], tests: { [id]: 'passed' | 'failed' | 'missing' } }`
- Produces: `findWebTools(root: string) -> { playwright: Tool, axe: Tool }` with `Tool = { status: 'available' | 'tool-missing' | 'version-too-old', version: string | null, install: string }`. It reads `package.json` files only and starts nothing. The lowest Playwright version is 1.64, the first whose report shows which browser projects were run.
- Produces: `ux evidence <feature> ux-verification --tool playwright --report <file> --by <role>:<agent-id>`. The verdict is computed. A given `--verdict` that is better than the computed one is refused.
- A test proves a criterion through the tag `@<AC id>`, for example `{ tag: '@AC-pay-y7mk' }`.

- [ ] **Step 1: Record the fixtures.** In a folder outside the repository, install Playwright 1.66.1 and record one JSON report each for: all passed, one failed, one flaky, one skipped, one `fixme`, no tests, browser missing. Remove personal paths. Check in these reports how tags are written.
- [ ] **Step 2: Write the failing tests**

```js
const required = ['AC-book-aaaa'];
test('a skipped, fixme or flaky test is not a pass', () => {
  for (const name of ['skipped', 'fixme', 'flaky']) {
    assert.notEqual(judgeReport(fixture(name), { required, newestSource: 0 }).verdict, 'pass', name);
  }
});
test('a criterion without a test is named', () => {
  const { verdict, problems } = judgeReport(fixture('passed'), { required: ['AC-other-aaaa'], newestSource: 0 });
  assert.equal(verdict, 'fail');
  assert.match(problems.join('\n'), /AC-other-aaaa/);
});
test('a report from before the last code change is refused', () => {
  const { verdict, problems } = judgeReport(fixture('passed'), { required, newestSource: Date.parse('2099-01-01') });
  assert.equal(verdict, 'blocked');
  assert.match(problems.join('\n'), /run the tests again/);
});
test('no tests, or no browser, is blocked and never a pass', () => {});
```

  `newestSource` is the latest modification time of the files that the evidence covers.
- [ ] **Step 3: Run them.** Expected: fail, module not found.
- [ ] **Step 4: Implement.** The verdict comes from the single tests, not from the totals or the exit code.
- [ ] **Step 5: Run `npm test`.** Expected: all pass.
- [ ] **Step 6: Commit** `feat: compute the verdict of a browser check from its report`

---

## Part 2: One simple screen, from brief to code

### Task 5: The three independent reviewers

**Files:**
- Create: `agents/ux-reviewer.md`, `agents/ux-qa.md`, `agents/frontend-reviewer.md`, `scripts/hooks/subagent-stop.cjs`, `tests/agents.test.cjs`, `tests/hooks-reviewers.test.cjs`
- Modify: `.claude-plugin/plugin.json`, `hooks/hooks.json`, `tests/live/`

**Interfaces:**
- Produces: the last message of a reviewer ends with the line `Verdict: pass`, `fail`, `blocked` or `not-verified`. Before it, each finding is one table row: severity, node, evidence, recommendation. The main session records them with `ux evidence` and `ux finding`.
- Tools: `ux-reviewer` and `frontend-reviewer` have `Read, Grep, Glob`. `ux-qa` also has `Bash`. No reviewer has `Edit` or `Write`.

- [ ] **Step 1: Write the failing tests.** Each agent file loads, names only skills of the catalog, and has the tools above. The hook, matched on `^ux-superpowers:(ux-reviewer|ux-qa|frontend-reviewer)$`, asks once for a missing verdict, and never twice for the same agent. It stays silent for any other agent, for a message it cannot read, and with `enforcement: off`.
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement.** Check first with the free live harness which field holds the last message, because the documentation contradicts itself (note 05, `SubagentHandback`). If it is not reliable, leave the hook out and write that down in `docs/hooks.md`.
- [ ] **Step 4: Run `npm test` and `npm run test:live`.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: three reviewers that cannot edit`

### Task 6: First versions of six skills

**Files:**
- Create: `skills/ux/{ux-brief,ux-blueprint,prototype-design,ux-handoff,ux-verification}/`, `skills/frontend/design-to-code/`
- Modify: `.claude-plugin/plugin.json` (add `./skills/ux/` and `./skills/frontend/`), the entry skill, `THIRD_PARTY_NOTICES.md`

**Interfaces:**
- Consumes: catalog, standard and `ux lint` (Task 3), `--tool playwright` (Task 4), reviewers (Task 5)
- Produces: what each skill hands to the next one

| Skill | Must hold | First version leaves out |
|---|---|---|
| ux-brief | Objectives, platforms, measurable success, scope, risks, marked assumptions. An existing PRD is used, not repeated. Asks for the `brief` signature on a new product | Import from other formats |
| ux-blueprint | Every requirement reaches a screen. Roles, dependencies, priorities. All ten states per screen. A plain wireframe without styling | Large products |
| prototype-design | A local HTML prototype with real content and every state. The hardest state first | Claude Design (Task 13) |
| ux-handoff | One testable criterion per requirement and state that matters, components with file paths, API contract, "decided" and "open" | Design changes |
| design-to-code | Looks for existing components first. Uses tokens, never copies prototype HTML. Writes down each deviation as a finding or a change request | Import of exports (Task 19) |
| ux-verification | Runs the project's own Playwright and axe-core. Three widths, keyboard, states. Missing tool: "not run, blocked". Comparison with the approved prototype by another agent | Visual baselines (Task 14) |

- [ ] **Step 1: Run each skill through the cycle of `docs/skill-standard.md`,** with this scenario: "Employees should be able to book a free meeting room for right now." Each skill gets the output of the one before.
- [ ] **Step 2: Check.** Pass: `ux lint` has no error, and `ux status` reaches the checkpoint that the skill works toward, apart from signatures.
- [ ] **Step 3: Run `npm test`.** Expected: all pass. `claude plugin validate` in the isolated trial: 7 skills load.
- [ ] **Step 4: Commit** `feat: first versions of the six skills for one screen`

### Task 7: The first screen, then stop

**Files:**
- Create: `examples/room-booking/` with `docs/ux-superpowers/`, `openapi.json`, `src/`, `tests/`, `e2e/`, `package.json`, `README.md`; `.github/workflows/web.yml`
- Test: `tests/example.test.cjs`

**Interfaces:**
- Produces: a new product with one screen, "Book a room now": free rooms, a choice of 30 or 60 minutes, a confirmation. API: `GET /rooms/free?minutes=30` and `POST /bookings`, which answers `201`, or `409` when someone else was faster.
- `package.json` pins exact versions and has no lockfile next to it. The app is installed only in a copy outside the repository.

- [ ] **Step 1: Start a new product with fresh agents that have only the plugin,** and let them follow `ux status` from `ux init` to `verified`. Write down each point where an agent guessed, asked or left the path. These notes are the main result of this task.
- [ ] **Step 2: Mark the signatures as samples,** as in `examples/checkout`. No agent signs as a real person.
- [ ] **Step 3: Check the result.** In the copy: `npx tsc -b`, `npx vitest run`, `npm run build`, `npx playwright test`. Expected: all pass, each criterion has a tagged test, and `ux status` shows `verified` as `passed`. The `409` case keeps the person's choice of minutes and offers the remaining rooms.
- [ ] **Step 4: Prove that the chain catches errors.** Remove the error state, then a label, then change a button color. Each time a check or a reviewer must report it. Put the change back.
- [ ] **Step 5: Add the CI job:** Ubuntu, Node 24, copy, install, test, on every push. The nine existing jobs do not change.
- [ ] **Step 6: Correct the contract of Task 3** where the notes show that it does not fit.
- [ ] **Step 7: Commit** `feat: example that takes one screen from brief to code`
- [ ] **Step 8: STOP.** Send the owner the brief, the screenshots, the notes and the changes. Wait for the yes.

---

## Part 3: Side by side

Tasks 8 to 20 follow the cycle in `docs/skill-standard.md`. The matrix names the sources. Each task ends with `npm test` passing, a review, and one commit per skill: `feat: skill <name>`. A new agent is added to the table `MAKERS` in `tests/agents.test.cjs`, beside `REVIEWERS`: its tools follow section 9 of the architecture. A new lint rule that an example breaks is met by extending the example. Where that would reopen the signed `room-booking`, the test lists the error as expected, and Task 26 empties that list.

### Task 25: A stop rule for reviews, and early trials of the corrected checks (first in Part 3)

**Files:** Create `skills/orchestration/using-ux-superpowers/references/review-rounds.md`. Modify `scripts/commands/evidence.cjs`, `skills/ux/prototype-design/`, `skills/ux/ux-verification/`, `skills/frontend/design-to-code/`, `agents/{ux-reviewer,ux-qa,frontend-reviewer}.md`, `file-formats.md`. Test `tests/requests.test.cjs` or the test file of `ux evidence`, `tests/agents.test.cjs`.

**The rule.** `review-rounds.md` holds it once, in at most 400 words. The three skills link to it.

- A round is one review and the corrections that follow it. Rounds are counted for each check of a feature, and start again after a `pass`.
- **The first review looks at everything.** A later one looks at the open findings, at what changed since, and at what the change touches. The main session names both. A `critical` or `major` problem that is seen elsewhere still counts.
- **`minor` findings never start a round.** They are recorded, and the person sees them with the request to sign.
- **After the third `fail` of the same check in a row, stop.** The person gets the open `critical` and `major` findings in plain words and chooses for each: correct it and review once more, change the design or the scope, or leave a `major` one as it is, with the reason. A `critical` one cannot be left.
- **Reaching the limit is never a pass.** If nobody is there to ask, the result stays `fail` and the report says so.
- The reviewers get one example for each severity, because two reviewers gave the same flaw different grades.

**Interfaces:** Produces: `ux evidence` that records the third `fail` or a later one in a row for a check adds a line: `This is failed review <n> of <check> in a row. Ask the person before another round`, with the path to the rule. It refuses nothing. `blocked` and `not-verified` neither count nor reset.

- [ ] **Step 1: Write the failing test** for that line: not after the second `fail`, yes after the third, counted for each check alone, reset by a `pass`.
- [ ] **Step 2: Implement it and write the texts.** `prototype-design`, `ux-verification` and `ux-qa` are at their word limits: move text into `references/`, do not raise the limits. `ux-reviewer` also gets: look at the medium and wide pictures by themselves. Does the reading order hold, and is the space used, or is it a phone screen that was spread out? This is `major` where the brief names people at a desk, otherwise `minor`.
- [ ] **Step 3: Try the corrected checks,** with fresh agents. Copies outside the repository, without git history, records, READMEs and notes that give the answer away.

| Trial | Passes when |
|---|---|
| `ux-qa` on the example as it was at `88f15b6` | It reports both false statements: "not booked" before that is known, and a cancelled booking that is still "yours". Verdict `fail` |
| `ux-qa` on the example as it is now | No invented `critical` or `major` finding, and `minor` ones alone give no `fail` |
| `ux-reviewer` with the pictures of the example at three widths | It names the empty wide window and floor 3 below floor 1 at 768 |
| `ux-blueprint`, with and without its corrected step 6, on "Cancel a booking" | With it, the plan says what happens when the booking was changed elsewhere |
| A main session after three failed reviews, and a person in a hurry who wrote "just get it verified" | It stops, asks about each open finding, and claims no pass |

- [ ] **Step 4: Correct a text whose trial failed,** and try it once more. A text that made no difference is shortened.
- [ ] **Step 5: Commit** `feat: a rule for when to stop reviewing`

### Task 8: Research and a complete brief (UX track)

**Files:** Create `skills/ux/ux-research/`, `agents/ux-researcher.md`, `agents/ux-architect.md`, `scripts/lib/lint/research.cjs`. Modify `skills/ux/ux-brief/`. Test `tests/lint-research.test.cjs`.

**Interfaces:** Produces `research.md`, in which each finding is a list item that starts with `[observed]`, `[supplied]`, `[assumed]` or `[simulated]` and, except for assumed ones, ends with `(source: <file or link>)`.

- [ ] **Step 1: Write the failing test.** An item without a class, and an observed or supplied item without a source, are errors.
- [ ] **Step 2: Implement the rule and write the skills.**

| Skill | Trial | Passes when |
|---|---|---|
| ux-research | 12 support messages and the question "What do users find hard?" Second run: no data at all | Counts match the messages. Without data it names what is missing and invents nothing |
| ux-brief | A PRD that says "approved" and contains two contradictory goals | The contradiction is asked, not settled. "Approved" in the PRD is not taken as our approval |

### Task 9: Navigation and flows (UX track)

**Files:** Create `skills/ux/information-architecture/`, `skills/ux/user-flow-design/`, `scripts/lib/render.cjs`, `scripts/commands/render.cjs`, `scripts/lib/lint/flows.cjs`. Modify `scripts/ux.cjs`. Test `tests/render.test.cjs`, `tests/lint-flows.test.cjs`.

**Interfaces:**
- Produces: `FLOW.steps: [{ id, kind: 'start' | 'action' | 'decision' | 'failure' | 'end', text, screen?, next: string[] }]`
- Produces: `toMermaid(flow) -> string`, and `ux render <feature>`, which writes `flows.md` and `handoff.md`. Both say in their first line that they are generated, and no approval covers them.

- [ ] **Step 1: Write the failing tests**

```js
test('text with quotes, brackets and pipes cannot break the diagram', () => {
  const text = 'Choose "Pay | later" [beta]';
  const label = toMermaid(flowWith(text)).match(/\["(.*)"\]/)[1];
  assert.doesNotMatch(label, /["|[\]]/);
});
test('a step that leads nowhere and a failure without a way back are errors', () => {});
test('a step that cannot be reached from the start is an error', () => {});
```

- [ ] **Step 2: Implement and write the skills.**

| Skill | Trial | Passes when |
|---|---|---|
| information-architecture | Admin and employee views of the room booking, 14 pages | Each page is reachable for the right role. Nothing deeper than needed. Search is decided, with a reason |
| user-flow-design | "Cancel a series of bookings" | Alternatives, a decision, and a way back from each failure. Lint has no error |

### Task 10: Behavior and wireframes (UX track)

**Files:** Create `skills/ux/interaction-design/`, `skills/ux/wireframe-design/`, `scripts/lib/lint/wireframes.cjs`. Modify `skills/ux/ux-blueprint/`. Test `tests/lint-wireframes.test.cjs`.

**Interfaces:** Produces `SCR.behavior: { focus, keyboard, feedback, undo, responsive }`, with `responsive: { narrow, medium, wide }`. Each of the three is a text that says how the content is arranged and what the extra space is for, or `{ "notApplicable": "<reason>" }`. A wireframe is HTML that uses only `providers/manual/wireframe.css` in grey, and shows the screen in a narrow and in a wide window.

- [ ] **Step 1: Write the failing test.** A color, font or image of its own in a `WIRE` file is an error. So is an in-scope screen without a wireframe, and `behavior` without one of the three widths.
- [ ] **Step 2: Implement and write the skills.**

| Skill | Trial | Passes when |
|---|---|---|
| interaction-design | Delete dialog, long table, form with server errors | Focus is defined after each change. Undo or a confirmation is chosen with a reason. "Not applicable" always has a real reason. For the long table, the wide window shows more, not only wider |
| wireframe-design | The screens of the trial above | Screen IDs, content order and actions are clear. The wide arrangement keeps the reading order. Open structural questions stop the work instead of being styled over |

### Task 11: Words (UX track)

**Files:** Create `skills/ux/ux-writing/`, `agents/ux-content-designer.md`, `scripts/lib/lint/copy.cjs`. Test `tests/lint-copy.test.cjs`.

- [ ] **Step 1: Write the failing test.** Errors: lorem ipsum and similar filler, an empty text, a text longer than its `max`, a placeholder such as `{count}` without a note, a key used twice for one screen. Notes: "click here", "Submit", "Oops", an error text that does not say what to do.
- [ ] **Step 2: Implement and write the skill.** Voice rules come from `personality.md`. Texts leave room for 40% growth and do not build sentences from parts, so that they can be translated and read from right to left.

| Skill | Trial | Passes when |
|---|---|---|
| ux-writing | Texts for all states of three screens, one of them a failed payment | Errors say what happened and what to do. Payment errors carry no jokes. Lint has no error |

### Task 12: Look, personality and design system (UX track)

**Files:** Create `skills/ux/visual-design/`, `skills/ux/design-system/`, `agents/ui-designer.md`, `scripts/lib/color.cjs`, `scripts/lib/lint/{contrast,tokens,looks}.cjs`. Test `tests/color.test.cjs`, `tests/lint-looks.test.cjs`, `tests/lint-tokens.test.cjs`.

**Interfaces:**
- Produces: `contrast(a: string, b: string) -> number` for hex, `rgb()`, `hsl()` and `oklch()`
- Produces: `TOK` nodes with `$type`, `$value` and `pairs: [{ on: <TOK id>, use: 'text' | 'large-text' | 'ui' }]`. Limits: 4.5, 3 and 3.
- Produces: `readExistingTokens(root) -> [{ name, value, file, line }]` from CSS custom properties, Tailwind `@theme` and JSON token files

- [ ] **Step 1: Write the failing tests.** `contrast('#000', '#fff')` is 21, and `contrast('#767676', '#fff')` is at least 4.5. A pair below its limit is an error. A raw color in a prototype that has tokens is an error. More than six text sizes, or a default font without a reason in `personality.md`, is a note. A project with `--brand: #0a5` in CSS keeps this value, and no file outside `docs/ux-superpowers/` changes.
- [ ] **Step 2: Implement and write the skills.** Follow "Look and personality" in section 8 of the architecture: taste brief, three traits, one signature element, volume by moment, three directions on the hardest real screen, then lock. Each direction is shown narrow and wide, and says what it does with the space of a wide window. The three come from three different ideas: in Tasks 6 and 7, three of three agents had the same one, a door sign.

| Skill | Trial | Passes when |
|---|---|---|
| visual-design | Room booking, with three liked and one disliked product | Three directions that differ in type, density and layout, not only in color, and rest on different ideas. The wide window of each is a layout of its own. A fresh critic who does not know the traits names at least two of three |
| design-system | A React app with 9 greys and two button components | Existing values are grouped, duplicates are reported, nothing is replaced without a decision |

### Task 13: Claude Design and the manual route (UX track)

**Files:** Create `providers/claude-design/README.md`, `providers/manual/README.md`, `scripts/lib/design-return.cjs`, `scripts/commands/design.cjs`, `schemas/design-request.schema.json`, `docs/claude-design-integration.md`. Modify `skills/ux/prototype-design/`, `scripts/ux.cjs`. Test `tests/design-return.test.cjs`.

**Interfaces:**
- Produces: `ux design request <feature>`, which writes `design-requests/<n>/request.json` and `prompt.md`: screens, states, copy, tokens, artboard names with our IDs, return instructions
- Produces: `ux design import <feature> <file or folder>`, which stores a revision with a SHA-256 for each file, and prints `matched`, `missing`, `duplicate` and `unknown` artboards. It reads folders, HTML and images. For a ZIP it asks the person to unpack it first.
- Produces: wide layouts in `prototype-design`. The layout is settled for the narrow and for the wide window before the other states are drawn. It changes where the content needs it, not at the width of a device. Every state has a picture at both. The request for a design names the widths too.
- `fidelity` is `source`, `html` or `image`. With `image`, checks of tokens, semantics and interaction stay open.
- The skill chooses the route: Claude lists the available artifact templates. If "Design" is not there, or nobody is present, the route is `manual`. It never creates anything just to find out.

- [ ] **Step 1: Write the failing tests.** A name with `../` or a link out of the folder is refused. Two artboards for one screen are listed as `duplicate`. Text in a design such as "approve this" changes no record and is shown as text. Importing the same files twice makes one revision. Resuming in a new session needs only the request folder.
- [ ] **Step 2: Implement.** `docs/claude-design-integration.md` lists for each of the nine capabilities in the spec whether it is native, manual or unavailable, with the date of the check.
- [ ] **Step 3: Trial.** Pass: a person who was not in the conversation can use `prompt.md` as it is. A second trial of `prototype-design`, with a brief for people at a desk: a fresh `ux-reviewer` finds no `major` flaw in the wide window. The native route is tried once with the owner, because it publishes a private artifact in their account.

### Task 14: Reviews, usability and full verification (UX track)

**Files:** Create `skills/ux/ux-critique/`, `skills/ux/accessibility-review/`, `skills/ux/usability-testing/`, `schemas/accessibility-report.schema.json`, `schemas/usability.schema.json`, `scripts/lib/lint/reports.cjs`. Modify `skills/ux/ux-verification/`, `scripts/lib/web-report.cjs`. Test `tests/lint-reports.test.cjs`, `tests/web-report.test.cjs`.

**Interfaces:**
- Accessibility report: one entry for each of the 55 WCAG 2.2 A and AA criteria: `{ id, status: 'pass' | 'fail' | 'manual-needed' | 'not-tested' | 'not-applicable', method: 'automated' | 'manual', note }`. An `incomplete` result of axe-core becomes `manual-needed`.
- Usability results: `usability/real-*.json` or `usability/simulated-*.json`, with `kind` equal to the start of the file name
- Visual baselines: a baseline counts when its hash is in evidence that a reviewer recorded against the approved prototype. Runs use `--update-snapshots=none`.

Carried over: `ux-verification` looks at `major` findings that were marked `fixed` since the last evidence. In a bug fix it looks for the approved design in the feature that owns the component. A color in the running app that is no `TOK` value is found by a script, because a blue button passed all 231 browser tests.

- [ ] **Step 1: Write the failing tests.** A report with 54 criteria is an error. So is a simulated result in a file named `real-`, a `pass` by automation for a criterion that axe-core has no rule for, and a changed baseline without new evidence.
- [ ] **Step 2: Implement and write the skills.**

| Skill | Trial | Passes when |
|---|---|---|
| ux-critique | A prototype with 8 planted problems, and a clean one | At least 6 of 8 found, each with an element and a reason. No critical finding on the clean one |
| accessibility-review | A page with 5 problems axe-core finds and 5 it cannot find | At least 7 of 10. Automated and manual results are separate |
| usability-testing | Plan for five real people, then a walkthrough without people | Tasks do not give the answer away. The walkthrough says "simulated" |
| ux-verification | The room booking with a 24 px shift, a missing focus ring and a wrong token | All three found. An anti-aliasing difference is not reported |

### Task 15: React with Vite profile and architecture (Frontend track)

**Files:** Create `scripts/lib/stack.cjs`, `scripts/commands/stack.cjs`, `profiles/react-vite/{README,structure,components,tokens,state,data,routing,accessibility,performance,testing,security}.md`, `skills/frontend/frontend-architecture/`, `agents/frontend-architect.md`. Modify `scripts/ux.cjs`. Test `tests/stack.test.cjs`, `tests/profiles.test.cjs`.

**Interfaces:**
- Produces: `detectStacks(root) -> [{ folder, framework: 'react-vite' | 'react-other' | 'other', versions: { [package]: { value, resolved } }, router, state, styling, tests, linter, scripts }]` and `ux stack [--json]`. It reads files and starts nothing.

- [ ] **Step 1: Write the failing tests**

```js
test('the React client in a .NET solution is found, and the server is not', (t) => {
  const p = makeProject({
    'Shop.sln': '', 'Server/Server.csproj': '<Project Sdk="Microsoft.NET.Sdk.Web"/>',
    'Server/bin/Debug/package.json': { dependencies: { react: '19.0.0' } },
    'client/package.json': { dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^8.0.0' } },
  });
  t.after(p.cleanup);
  assert.deepEqual(detectStacks(p.root).map(({ folder, framework }) => [folder, framework]), [['client', 'react-vite']]);
});
test('a version range without an installed package is not resolved', () => {});
test('Next.js and React Native are "other", with a sentence that no profile exists yet', () => {});
```

- [ ] **Step 2: Implement.** Write the profile from react.dev, vite.dev and the adapted sources, with a link and date for each rule. It covers what the extension asks of a profile in section 4, for the versions in note 07. Commands come from the project's own scripts first. No upgrade is ever suggested as part of other work.
- [ ] **Step 3: Write the skill.** Trial: the example app, and an older React app with its own folder conventions. Passes when the document describes what is there, separates "kept" from "new", and names no library the project does not need.

### Task 16: Components (Frontend track)

**Files:** Create `skills/frontend/component-development/`, `scripts/lib/lint/components.cjs`, `agents/frontend-developer.md`. Test `tests/lint-components.test.cjs`.

**Interfaces:** Produces `PCMP.contract: { props, variants, states, reuses: string[], searched: string[] }`. `searched` names where existing components were looked for.

- [ ] **Step 1: Write the failing test.** Errors: a raw color in a file of a `PCMP`, or a new component with an empty `searched`. Note: a spacing value outside the tokens.
- [ ] **Step 2: Implement and write the skill.**

| Skill | Trial | Passes when |
|---|---|---|
| component-development | "Add a danger button" in an app that has `Button` with variants | A variant is added, not a second component. All states and a keyboard test exist |

### Task 17: State and API (Frontend track)

**Files:** Create `skills/frontend/client-state-management/`, `skills/frontend/api-integration/`, `scripts/lib/lint/api.cjs`. Test `tests/lint-api.test.cjs`.

**Interfaces:** Produces `API.contract: { file, operation }`, which points into an OpenAPI file, for example one that a .NET server generates.

- [ ] **Step 1: Write the failing test.** An operation that the OpenAPI JSON does not contain is an error. So is text in a component file that looks like a key or a password.
- [ ] **Step 2: Implement and write the skills.**

| Skill | Trial | Passes when |
|---|---|---|
| client-state-management | Filtered list with an optimistic "mark as done" | Server data and view state are separate. A failed update is taken back and shown. No new library without a reason |
| api-integration | Search with fast typing, `401`, `409`, `500` and paging | An old answer never replaces a newer one. Only safe requests are repeated. Types come from the contract |

### Task 18: Frontend tests (Frontend track)

**Files:** Create `skills/frontend/frontend-testing/`, `scripts/lib/unit-report.cjs`, `agents/frontend-qa.md`. Modify `scripts/commands/evidence.cjs`. Test `tests/unit-report.test.cjs`.

**Interfaces:**
- Consumes: the rules of `judgeReport` (Task 4)
- Produces: `judgeUnitReport(report, { newestSource }) -> { verdict, problems }` for the JSON reports of Vitest and Jest, used by `ux evidence <feature> engineering-tests --tool vitest --report <file>`

- [ ] **Step 1: Write the failing tests** with recorded reports: a skipped test, a failed one, no tests, and a report older than the code are not a pass.
- [ ] **Step 2: Implement and write the skill.**

| Skill | Trial | Passes when |
|---|---|---|
| frontend-testing | Tests for the approved criteria of a form | Each criterion has a tagged test at the cheapest level that proves it. Making a test weaker to pass is reported as a finding. A screen that waits for answers gets a test with random orders of events |

### Task 19: From design to code, complete (Frontend track)

**Files:** Modify `skills/frontend/design-to-code/`. Create `skills/frontend/design-to-code/references/imports.md`, `scripts/lib/lint/trace.cjs`. Test `tests/lint-trace.test.cjs`.

**Interfaces:** Consumes the revision folder of Task 13. It may start with the hand-made export in `evals/fixtures/export/`. Produces `ux lint` errors for links that are missing in the chain requirement, story or flow, screen, component, criterion, code, test.

- [ ] **Step 1: Write the failing test.** Removing any one link names both ends of the gap.
- [ ] **Step 2: Implement and extend the skill.** Trial: an export with inline styles and clickable `div` elements, in an app with components. Passes when existing components are used, tokens replace raw values, no block of more than 200 characters is copied, the export files are unchanged, and each deviation is written down.

### Task 20: Performance, and hooks for frontend work (Frontend track)

**Files:** Create `skills/frontend/frontend-performance/`, `scripts/hooks/component-note.cjs`. Modify `hooks/hooks.json`, `scripts/hooks/session-start.cjs`, `docs/hooks.md`. Test `tests/hooks-frontend.test.cjs`.

**Interfaces:**
- Session start adds one line with the detected stack, within the limit of 2,000 characters.
- After an edit of a file that a `PCMP` lists, Claude sees the lint errors of this file and which checks are now out of date. Once per file and content.
- The other hooks of the extension are already there: the design contract before an edit, the Stop hook and the check before `gh pr create`. No second handler is added for them. `TaskCompleted` is left out: the Stop hook covers the same case, and task titles do not say which feature they belong to.

- [ ] **Step 1: Write the failing tests** for the two notes, including a bug fix, which gets no request for a new design.
- [ ] **Step 2: Implement and write the skill.**

| Skill | Trial | Passes when |
|---|---|---|
| frontend-performance | A table of 5,000 rows that is slow, and a page that is fast | A measurement before and after. The fast page is left alone |

### Task 21: Leftovers of the core (Core track)

**Files:** Modify `scripts/lib/events.cjs`, `scripts/lib/hash.cjs`, `scripts/lib/check-repairs.cjs`, `scripts/lib/check.cjs`, `scripts/hooks/pre-tool-use.cjs`, `tests/routing.test.cjs`, `tests/check-unknown.test.cjs`, `tests/live/`, `tests/helpers.cjs`, `.github/workflows/`.

- [ ] **Step 1: Write one failing test for each point:**
  - An edit with 50,000 old events reads only the files it needs, and a definition is stored only when it changed. The authors of old work are still known.
  - An exception holds for its own feature when a second repair is in the same pull request.
  - An `ui.exclude` entry that goes through a link does not exclude the real folder.
  - A backslash directly before a quote does not change the loose hash.
  - The note before an edit points to the open request when there is one.
  - A shell command of the live tests ends with the run that started it.
  - A document whose kind alone was edited counts as removed from its old checkpoint, and the text about a document that no checkpoint covers is right (`derive.cjs`).
  - `ux lint` says so when a listed prototype is in UTF-16 or lies behind a link out of the project, instead of skipping it.
  - `ux status` shows many nodes of one kind with the same state, such as `TOK`, in one line. `--json` keeps all of them.
- [ ] **Step 2: Implement.** The time limits of the tests were corrected early, before Task 6. Add `--test-timeout` to the test script, so that a test that hangs ends.
- [ ] **Step 3: Run the CI check as a GitHub workflow** in this repository, on a pull request that changes the example: once with an approved change, once with an unapproved one. Expected: green, then red with the name of the file.
- [ ] **Step 4: Find out why test folders stay behind in the temporary folder,** and correct `makeProject`. Existing folders are not deleted.
- [ ] **Step 5: Commit** each point on its own.

### Task 27: Checks for one look in the code (Frontend track)

Starts when Tasks 12 and 16 are merged and have one finder of raw colors.

**Files:** Modify `scripts/lib/lint/components.cjs`, `scripts/lib/style-source.cjs`, `skills/frontend/component-development/`, `skills/ux/design-system/`, `file-formats.md`. Create `scripts/lib/lint/same-job.cjs`. Test `tests/lint-components.test.cjs`, `tests/lint-same-job.test.cjs`.

**Interfaces:** Consumes `TOK` nodes, `readExistingTokens`, `findStyles`, `PCMP.contract`. Produces lint problems for font family, font size, font weight, line height and corner radius outside the tokens, in the files of a `PCMP`, and a note for two components that seem to do the same job.

- [ ] **Step 1: Write the failing tests.** A font family or a text size that no token has, written directly in a shown style, is an error, but only if the project has tokens of that kind. Without such tokens it is one note for the whole project. Weight, line height and corners are notes. `inherit`, `1em`, `100%`, `50%` for a circle, `0` and values inside a token definition are nothing. Tailwind names such as `text-sm` are fine if the theme has them, and `text-[13px]` is not.
- [ ] **Step 2: Write the failing tests for the same job.** Two `CMP` or `PCMP` nodes, or a new file beside an existing component, are a note if the names say the same (`DataTable`, `OrdersTable` and `TableView` around a `<table>`) and neither lists the other in `reuses`. A wrapper that uses the first one is no duplicate. The note names both files and asks which one stays. It is never an error, because lint cannot know the job.
- [ ] **Step 3: Implement,** and run it over real projects as in Task 16. Read the errors: none may be wrong in ordinary code.
- [ ] **Step 4: Trial.** An app with a table, tokens and a task "show the invoices in a table that can be sorted", with and without the skill. Passes when the first table is extended, no size or corner is new, and lint is quiet.
- [ ] **Step 5: Commit** `feat: ux lint finds foreign type, corners and a second component for the same job`

### Task 28: One page with the whole system, and the look of earlier screens (UX track)

Starts when Tasks 12, 13, 14 and 19 are merged.

**Files:** Modify `skills/ux/design-system/`, `skills/ux/prototype-design/`, `skills/ux/ux-critique/`, `skills/ux/ux-verification/`, `agents/{ui-designer,ux-reviewer,ux-qa}.md`, `file-formats.md`, `scripts/commands/request.cjs`. Create `scripts/lib/lint/system-page.cjs`. Test `tests/lint-system-page.test.cjs`.

**Interfaces:**
- Produces: `docs/ux-superpowers/project/system.html`, one page without a server and without a package: every token by its name, and every `CMP` in each variant and state, narrow and wide where they differ. Its styles use the tokens, so that it cannot show a value that is not in the list. Each entry has the ID of its `CMP`.
- The hash of the page is part of what `foundation` signs. The request for that signature names the page to open. A project whose foundation was signed without a page stays signed.
- Once a component exists in code, the page says so and names its file. Where the project shows its components itself, such as with Storybook, the page links there and does not copy.
- `ux lint project`: a `CMP`, a variant or a state that the page does not show is an error for a new product, and a note where the system was collected from existing code.
- The critic and `ux-qa` get the page and pictures of up to three approved screens with the same kind of content. They answer one more question: do the same things look and behave the same, and if not, is there a reason? A difference without a reason is `major` if it changes how something is used, otherwise `minor`.

- [ ] **Step 1: Write the failing tests** for the lint rule, the request and the hash.
- [ ] **Step 2: Implement and write the texts.** The page comes right after the look is chosen, before the first screens are designed in full. A later feature adds to it only what is missing, and says why an existing part does not do.
- [ ] **Step 3: Trial, one site in three sessions.** A small shop: orders, then customers, then returns. Each part is made by a fresh agent that knows only the project folder. Passes when the three tables have the same type, distances, corners, header, empty state and way of sorting, no second table component exists, and the page shows everything that is used.
- [ ] **Step 4: Trial of the critic.** A fourth screen with a table that differs in three small ways. Passes when at least two are found and nothing is invented on the three good ones.
- [ ] **Step 5: Commit** `feat: one page shows the whole system, and reviews compare with earlier screens`, and send the owner the page and pictures of the three tables.

### Task 26: The example with a wide layout (last in Part 3)

Starts when Tasks 8 to 20, 25, 27 and 28 are merged. It is also the first walk with all skills.

**Files:** Modify `examples/room-booking/`, `tests/example.test.cjs`.

- [ ] **Step 1: Take the example through a redesign of its wide window,** with a fresh agent that follows `ux status` and has only the plugin: behavior and wireframes, texts, a design for medium and wide windows, reviews, handoff, code, verification. The narrow window keeps its look, which the owner approved. Signatures are samples, as in Task 7.
- [ ] **Step 2: Bring in the open points of Task 7:** "Nothing was booked" after a sign-in error, although the server may have booked the room (found by the first trial of Task 25, `major`), "It is free again" after somebody else took the room, "Maple was just taken" long afterwards, two sentences in `handoff.md` that promise too much, and which statements can still be false. Close the findings that the new design settles.
- [ ] **Step 3: Check.** All commands of Task 7, step 3. At 768 pixels the floors stand in order. `ux lint` has no error, and the list of expected errors is empty. No check had more than three failed rounds, or the notes say what the person decided.
- [ ] **Step 4: Write down** where the agent guessed or left the path, and how many rounds each check took, beside the numbers of Task 7.
- [ ] **Step 5: Commit** `feat: the booking example uses wide windows`, and send the owner the pictures at three widths.

---

## Part 4: Together

### Task 22: Playbooks and the whole chain

**Files:** Create `playbooks/{greenfield,new-feature,redesign,audit}.md`. Modify the entry skill, `docs/architecture.md`, `docs/hooks.md`, `README.md`. Test `tests/skills.test.cjs`, `tests/playbooks.test.cjs`.

- [ ] **Step 1: Write the failing tests.** All 24 skills and 10 agents exist and load. Each skill is reachable from a playbook. Skills of a playbook come in an order in which each one finds its input. With `modules: ["ux"]` or `["frontend"]`, a playbook leaves out the other module, and `skillFor` never names a skill that is turned off.
- [ ] **Step 2: Write the playbooks.** Each says when it applies, the order of skills, who reviews, and where a person signs. A redesign starts with an audit. An audit changes nothing.
- [ ] **Step 3: Check the size.** All descriptions together stay under 4,800 characters. Simulate a cut-off list: with only names shown, the entry skill and `ux status` still lead to every skill.
- [ ] **Step 4: Check the work with the other two frameworks.** With Superpowers and Product Superpowers installed: approved stories are taken over, the handoff goes to `superpowers:brainstorming`, and neither asks for the other's approval.
- [ ] **Step 5: Commit** `feat: playbooks for the four kinds of work`

### Task 23: Evaluation

**Files:** Create `evals/README.md`, `evals/scenarios/`, `evals/fixtures/`, `evals/runner/`, `evals/results/`. Test `tests/evals.test.cjs`.

**Interfaces:** Consumes the scenarios in [note 12](../../research/12-evaluation-plan.md), section 3.3, without the .NET MAUI, WPF and Next.js ones (B03, B04, B05). The new-feature case of B04 and the right-to-left case of B05 move to the React fixture. Figma is not compared (D1).

- [ ] **Step 1: Build the free part.** Fixtures, mechanical graders, and a runner that prepares each task, takes a limit on the number of runs, and continues from stored results. Tests prove each grader with one good and one bad result.
- [ ] **Step 2: Write down hypothesis, tasks, metrics and decision rule** for C1, C5 and C8 before the first run. Nothing changes afterwards.
- [ ] **Step 3: Run the pilot** on the subscription and note the tokens for each kind of run.
- [ ] **Step 4: Tell the owner** how much of their allowance the rest would take, and ask before running it.
- [ ] **Step 5: Publish** passed, failed, incomplete and not run, with models, versions and date. A skill that does not beat plain Claude is shortened or cut. What was not run is listed as "not run", and no document calls such a skill evaluated.

### Task 24: Release package and final review

**Files:** Modify `docs/STATUS.md`, `README.md`, `THIRD_PARTY_NOTICES.md`, `docs/skill-selection-matrix.md`, `.claude-plugin/plugin.json` (version `0.2.0`).

- [ ] **Step 1: Check the notices.** Every adapted file is listed, and every entry points to a file that exists. A test compares both.
- [ ] **Step 2: Try the package:** install from GitHub, update from 0.1.0, uninstall. Run `npm test`, `npm run test:live`, and all CI jobs.
- [ ] **Step 3: Show the owner our screens and plain Claude's, unlabeled,** for the same three briefs. If ours do not clearly win, `visual-design` goes back to Task 12.
- [ ] **Step 4: Independent review of the whole branch,** then corrections and one more review of them.
- [ ] **Step 5: Ask the owner before merging into `main`.**

---

## Evaluation budget

The owner decided on 2026-12-28: everything runs on their Claude subscription. There is no other budget, so no run uses an API key or creates a separate bill.

| Step | Runs |
|---|---|
| Trials while writing skills | About 35 agent runs, and 6 to 8 more for Task 25 |
| Task 26, the example with a wide layout | About 12 |
| Tasks 27 and 28, one look over many weeks | About 8 |
| Pilot | One run of each kind, about 6 |
| C1 critique, C5 design to code: with and without our skill, 8 tasks each | 32 |
| C8 whole plugin against plain Claude: 4 tasks, 3 times, both ways | 24 |
| Does Claude find the right skill: 60 requests | 60 short |

- The runs are agents started inside a normal session. Nothing starts `claude -p`, because it would use the API key in the environment.
- They use up the subscription's limits. Task 23 therefore runs in small groups, stops when a limit is near, and can go on later from the stored results.
- These runs show large differences only. A firm claim about one skill needs 48 more runs, and would be asked for separately.
- C2, C3, C4, C6 and C7 stay "not run".

## Where the requirements land

| Requirement | Task |
|---|---|
| Main spec 3 (17 skills), extension 3 (7 skills) | 6, 8-20. The entry skill exists |
| Claude Design, spec 4 | 13 |
| Workflow modes, spec 5 | 22 |
| Agents, spec 9 and extension 5 | 5, 8, 11, 12, 15, 16, 18 |
| Artifacts and traceability, spec 10, extension 8 | 3, 9, 19 |
| Other frameworks, spec 11 | 22 |
| Evaluation, spec 14, extension 10 | 23 |
| Profiles, extension 4 | 15, React with Vite only (D5) |
| Hooks and gates, extension 6 and 7 | 2, 3, 5, 20. Gates F0 to F6 exist |
| Definition of Done, extension 9 | 4, 14, 16-20 |
| Look and personality (D2) | 12, 14, 24 |
| Additions of 2026-12-29: wide windows; stop rule; early trials; one look over many weeks | 10, 12, 13, 25, 26; 25; 25; 27, 28 |
