# Milestone 1: Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable Claude Code plugin that records design approvals, computes which checkpoints still hold after any change, and reports unapproved UI work in Claude Code and in CI.

**Architecture:** A dependency-free Node core computes gate status from committed files: artifacts, plus one immutable file per decision or evidence record. The `ux` command line, one hook program and a CI check are thin adapters over that core. Status is never stored.

**Tech Stack:** Node 22, 24 and 26, CommonJS, standard library only, `node:test`, GitHub Actions.

**Spec:** [`docs/architecture.md`](../../architecture.md) and [`spec/decisions.md`](../../../spec/decisions.md). Background: [`docs/research/11-state-and-gates.md`](../../research/11-state-and-gates.md) and [`docs/research/13-live-hooks.md`](../../research/13-live-hooks.md).

## Global Constraints

- Claude Code `>=2.1.334`; Node `>=22`. Windows, Linux and macOS.
- No runtime or development dependencies. Never commit a lockfile: `package.json` plus a lockfile makes Claude Code install packages.
- Hooks make no network calls, install nothing and start no `git` process.
- State files are JSON or Markdown, never YAML.
- Hooks never return `permissionDecision: "allow"` or `updatedInput`. Allowing means printing nothing, which keeps the user's own permission prompts.
- Hooks exit 0 and print JSON or nothing. Any internal error is swallowed after writing one line to stderr. Hook entries use exec form (`command: "node"` with `args`), `timeout: 10`, and leave `onFailure` unset.
- `enforcement` is `off`, `warn` or `block`. The default is `warn`.
- The command line can never record a human decision. Only the typed-command hook writes `approver.type: "human"`.
- Text added at session start is at most 2,000 characters and contains the current state digest.
- Text is normalized before hashing: CRLF to LF, Unicode NFC, trailing whitespace removed from each line.
- Skill descriptions are at most 200 characters.
- Project files live in `docs/ux-superpowers/` (committed) and `.ux-superpowers/` (local, with its own `.gitignore` containing `*`).
- The documentation calls hooks a "workflow guard, not a security boundary".

## Review Focus

1. **A file is opened with Windows line endings on one machine and Unix ones on another:** approvals still hold. (Task 1)
2. **An artifact is half-edited or contains broken JSON:** status names the file as invalid, and no hook crashes or blocks unrelated work. (Tasks 3, 7)
3. **An approval code is typed twice, typed after the design changed, or mistyped:** nothing is approved, and the message says why. (Task 5)
4. **A path has spaces, accents, backslashes or different letter case on Windows:** it maps to the right component. (Task 4)
5. **An artifact is deleted, or two artifacts depend on each other:** status reports it and finishes. (Task 3)

## Deferred on purpose

- SubagentStart and SubagentStop handlers arrive with the agents in milestone 2.
- The derived cache: computing status from 1,000 records took 146 ms, which is acceptable for now.
- Playbooks, state-matrix rules, personality checks and design providers: milestone 2.
- Timeouts and escalation: when an external orchestrator exists.

## File structure

| File | Responsibility |
|---|---|
| `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | Package definition |
| `package.json` | `test` script and Node version only |
| `scripts/lib/hash.cjs` | Normalizing and hashing |
| `scripts/lib/paths.cjs` | Project root, layout, path comparison, globs |
| `scripts/lib/schema.cjs` | Small JSON Schema validator |
| `scripts/lib/config.cjs` | Defaults and loading of `config.json` |
| `scripts/lib/records.cjs` | Immutable decision, evidence and finding files |
| `scripts/lib/artifacts.cjs` | Reading artifacts into nodes |
| `scripts/lib/derive.cjs` | Node and checkpoint status |
| `scripts/lib/gates.cjs` | Checkpoint and gate definitions, as data |
| `scripts/lib/mapping.cjs` | File to component and feature |
| `scripts/lib/requests.cjs` | Approval requests and codes |
| `scripts/lib/events.cjs` | Event log and authorship |
| `scripts/lib/routing.cjs` | Prompt classification |
| `scripts/ux.cjs` | Command line |
| `scripts/hook.cjs`, `scripts/hooks/<event>.cjs` | Hook dispatcher and one handler per event |
| `hooks/hooks.json` | Hook registration |
| `commands/approve.md`, `commands/reject.md` | Commands a person types |
| `skills/orchestration/using-ux-superpowers/SKILL.md` | Entry skill |
| `schemas/*.schema.json` | One schema per file type |
| `tests/` | Mirrors `scripts/`; `tests/helpers.cjs` builds temporary projects |

---

### Task 1: Package skeleton, hashing and paths

**Files:**
- Create: `package.json`, `.gitattributes`, `LICENSE` (MIT, "UX Superpowers contributors"), `.claude-plugin/plugin.json`, `scripts/lib/hash.cjs`, `scripts/lib/paths.cjs`, `tests/helpers.cjs`, `.github/workflows/ci.yml`
- Test: `tests/hash.test.cjs`, `tests/paths.test.cjs`

**Interfaces:**
- Produces:
  - `normalizeText(text: string): string`, `canonicalJson(value): string` (sorted keys), `sha256(input: string|Buffer): string` (hex), `hashFile(absPath): string` (text is normalized; a file containing a NUL byte in its first 8,000 bytes is hashed raw)
  - `findRoot(startPath): string|null`, which walks up to the nearest `docs/ux-superpowers/config.json`
  - `layout(root): {config, project, features, local, events, sessions, requests}` with absolute paths
  - `toRel(root, absPath): string` (forward slashes), `samePath(a, b): boolean`, `matchGlob(rel, glob): boolean` supporting `**`, `*` and `?`. Both comparisons ignore case on Windows and macOS
  - `tests/helpers.cjs`: `makeProject(files: Record<string, string|object>): {root, write(rel, content), read(rel), cleanup()}`

- [ ] **Step 1: Write the failing tests**

```js
test('line endings and trailing spaces do not change a hash', () => {
  assert.equal(sha256(normalizeText('a  \r\nb\r\n')), sha256(normalizeText('a\nb\n')));
});
test('composed and decomposed accents hash the same', () => {
  assert.equal(normalizeText('e\u0301'), normalizeText('\u00e9'));
});
test('key order does not change canonical JSON', () => {
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] }), '{"a":[2,{"c":2,"d":1}],"b":1}');
});
test('binary files are hashed raw', () => {
  assert.notEqual(hashBuffer(Buffer.from([0, 13, 10])), hashBuffer(Buffer.from([0, 10])));
});
test('nearest config wins in a monorepo', () => {
  const p = makeProject({ 'docs/ux-superpowers/config.json': {}, 'apps/web/docs/ux-superpowers/config.json': {} });
  assert.equal(findRoot(path.join(p.root, 'apps/web/src/a.tsx')), path.join(p.root, 'apps', 'web'));
  assert.equal(findRoot(path.join(p.root, 'other/b.ts')), p.root);
});
test('globs', () => {
  assert.ok(matchGlob('src/ui/a/B é.tsx', 'src/ui/**'));
  assert.ok(!matchGlob('src/uix/a.tsx', 'src/ui/**'));
  assert.ok(matchGlob('src/a.test.tsx', '**/*.test.*'));
});
test('Windows and macOS paths ignore case, Linux paths do not', () => {
  assert.equal(samePath('SRC/Ui/A.tsx', 'src/ui/a.tsx'), process.platform !== 'linux');
});
```

`hashBuffer(buf): string` is exported too, and `hashFile` uses it.

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, modules not found.
- [ ] **Step 3: Implement both modules and the helper.** `package.json` holds `"private": true`, `"engines": {"node": ">=22"}` and `"scripts": {"test": "node --test \"tests/*.test.cjs\""}` (passing the folder itself fails on Node 22). `.gitattributes` holds `* text=auto eol=lf`.
- [ ] **Step 4: Write `plugin.json`** with `name: "ux-superpowers"`, `version: "0.1.0"`, `license: "MIT"`, `engines: {"claude-code": ">=2.1.334"}`, `skills: ["./skills/orchestration/"]`. The two other module folders are added in later milestones, because a listed folder that does not exist is an error. Create `skills/orchestration/.gitkeep`.
- [ ] **Step 5: Write `ci.yml`:** on push and pull request, run `npm test` on `ubuntu-latest`, `windows-latest` and `macos-latest` with Node 22, 24 and 26. No install step.
- [ ] **Step 6: Run `npm test`.** Expected: PASS.
- [ ] **Step 7: Commit** `feat: add package skeleton, hashing and path handling`.

---

### Task 2: Schemas, configuration and immutable records

**Files:**
- Create: `scripts/lib/schema.cjs`, `scripts/lib/config.cjs`, `scripts/lib/records.cjs`, `schemas/{config,feature,nodes,decision,evidence,finding}.schema.json`
- Test: `tests/schema.test.cjs`, `tests/records.test.cjs`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `validate(schema, value): string[]`, which returns messages such as `"/nodes/0/id: must match ^[A-Z]+-"`. Supported keywords: `type`, `required`, `properties`, `additionalProperties`, `items`, `enum`, `const`, `pattern`, `minLength`, `minItems`. Any other keyword except `$schema`, `$id`, `title`, `description` and `x-ux-editorial` throws.
  - `loadConfig(root): {config, errors: string[]}`. An invalid file gives the defaults plus errors.
  - `writeRecord(dir, record): string` returns the file name `<time36>-<hash12>.json`
  - `readRecords(dir, schema): {records: Array<{file, data}>, problems: string[]}`

Default configuration:

```json
{
  "schema": "ux/config@1",
  "enforcement": "warn",
  "modules": ["ux", "frontend"],
  "ui": { "include": [], "exclude": ["**/*.test.*", "**/*.spec.*", "**/*.stories.*"], "unknown": "warn" },
  "approvals": {
    "structure": "human", "design": "human", "handoff": "agent", "verified": "computed",
    "releaseAssurance": "local-prompt", "neverWaive": []
  },
  "retries": { "stopBlocks": 2 }
}
```

Record shapes, required fields only:

- **Decision** `ux/decision@1`: `decision` (`approve`, `reject`, `waive`, `exception`), `feature` (a slug, or `project`), `checkpoint` (`foundation`, `structure`, `design`, `handoff`, `verified`), `covers` (`{nodeId: {own, deps: {nodeId: own}}}`), `approver` (`{type: human|agent|automation, id, assurance: none|local-prompt|external-verified}`), `at`. `reject`, `waive` and `exception` also need `reason`; `waive` and `exception` also need `expires`. Optional: `supersedes`, `evidence`, `request`. Approving unchanged content again is a normal `approve`.
- **Evidence** `ux/evidence@1`: `check`, `feature`, `verdict` (`pass`, `fail`, `blocked`, `not-verified`), `covers` (`{nodeId: own}`), `sources` (`{relPath: sha256}`), `producer` (`{type, id, role}`), `at`. Optional: `tool`, `report` (`{path, sha256}`), `details`.
- **Finding** `ux/finding@1`: `id`, `feature`, `severity` (`critical`, `major`, `minor`), `status` (`open`, `fixed`, `wont-fix`), `nodes`, `evidence`, `recommendation`, `at`. A status change is a new record with the same `id`; the latest `at` wins.

- [ ] **Step 1: Write the failing tests**

```js
test('an unsupported keyword is a programming error', () => assert.throws(() => validate({ oneOf: [] }, 1)));
test('errors name the exact location', () =>
  assert.deepEqual(validate({ type: 'object', required: ['id'] }, {}), ['/id: is required']));
test('an edited record is ignored and reported', () => {
  const file = writeRecord(dir, decision);
  fs.writeFileSync(path.join(dir, file), JSON.stringify({ ...decision, reason: 'changed' }));
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 0);
  assert.match(problems[0], /content does not match its name/);
});
test('a record is still valid after git changes its line endings', () => { /* rewrite the file with CRLF; records.length === 1 */ });
test('a leftover .tmp file is ignored', () => { /* write x.json.tmp; problems is empty */ });
test('a waiver without an expiry date is invalid', () => { /* problems[0] matches /expires: is required/ */ });
test('a broken config falls back to warn and reports it', () => { /* config.enforcement === 'warn', errors.length === 1 */ });
```

- [ ] **Step 2: Write the concurrency test.** Twenty-four child processes each call `writeRecord` 25 times in one folder with distinct content. Assert 600 readable records and no problems.
- [ ] **Step 3: Run the tests.** Expected: FAIL.
- [ ] **Step 4: Implement.** `writeRecord` writes `<name>.tmp` in the same folder, calls `fsync`, then renames. The hash in the name is the first 12 characters of `sha256(canonicalJson(record))`. On `EPERM` or `EBUSY`, retry with random delays up to 60 times. Conditional requirements (`expires`, `reason`) are checked in `records.cjs`, since the validator has no conditionals.
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: add schemas, configuration and immutable records`.

---

### Task 3: Artifacts, invalidation and checkpoint status

**Files:**
- Create: `scripts/lib/artifacts.cjs`, `scripts/lib/gates.cjs`, `scripts/lib/derive.cjs`
- Test: `tests/artifacts.test.cjs`, `tests/derive.test.cjs`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:
  - `loadFeature(root, slug): {feature, nodes: Map<id, Node>, invalid: Array<{file, message}>}` where `Node = {id, kind, file, own, deps: string[], data}`
  - `deriveFeature(root, slug, {now?: Date}): FeatureStatus`

```ts
type FeatureStatus = {
  feature: string, changeType: string, digest: string,
  nodes: Record<string, 'draft'|'approved'|'changed'|'suspect'|'held'|'rejected'>,
  checkpoints: Record<'structure'|'design'|'handoff'|'verified',
    { status: 'not-applicable'|'blocked'|'open'|'awaiting-approval'|'passed'|'rejected'|'stale'|'waived',
      gates: Record<string, boolean>, missing: string[] }>,
  owed: string[], invalid: Array<{file, message}>, problems: string[]
}
```

**File formats**
- `feature.json` (`ux/feature@1`): `slug`, `title`, `changeType` (`greenfield`, `feature`, `redesign`, `bugfix`, `refactor`, `emergency`, `audit`), `sources` (globs), `documents` (`[{id, kind, path, deps}]`).
- Every other `*.json` directly in the feature folder, and `project/tokens.json` and `project/components.json`, is `{"schema": "ux/nodes@1", "nodes": [{"id", "kind", "title", "deps": [], ...}]}`.
- Node kinds: `REQ`, `US`, `FLOW`, `SCR`, `CMP`, `TOK`, `PROTO`, `AC`, `PCMP`, `API`, `DOC`. IDs match `^[A-Z]+-[a-z0-9-]+-[a-z2-7]{4}$`.
- A document becomes a `DOC` node hashed by file content. This covers `brief.md`, `blueprint.md`, an outside PRD and `project/frontend-architecture.md`. A document's `kind` is `brief`, `blueprint`, `requirements`, `architecture` or `prototype`.
- `own` is the hash of the node without fields named `notes`, `rationale` or `comment`. `PROTO` and `PCMP` nodes have `files: [relPath]`. For `PROTO` the file hashes are part of `own`, so a changed prototype needs a new approval. For `PCMP` only the paths are, so editing code never reopens a design or handoff approval.

**Node rules**, checked in this order against the latest applicable decision: own hash differs → `changed`; a direct dependency's hash differs from the approved one → `suspect`; any dependency not approved → `held`; otherwise `approved`. No decision → `draft`. For equal hashes, a rejection beats an approval unless a human approval lists it in `supersedes`.

**What a decision covers.** A checkpoint passes when its needs are met, every covered node is `approved`, and a valid approval for that checkpoint includes them. `verified` has no covered nodes and no signature.

| Checkpoint | Covered nodes |
|---|---|
| foundation (project only) | `TOK` and `CMP` nodes in `project/`, and the `architecture` document |
| structure | `REQ`, `US`, `FLOW`, `SCR`, and the `requirements`, `brief` and `blueprint` documents |
| design | `PROTO`, and `CMP` and `TOK` nodes in the feature folder |
| handoff | `AC`, `PCMP`, `API` |

Project nodes are loaded with every feature. Their decisions are in `project/decisions/`, so they are approved once and reused.

**Checkpoint rules** in `gates.cjs`

| Checkpoint | Applies to | Needs |
|---|---|---|
| structure | greenfield, feature, redesign | At least one `REQ`; documents `brief` and `blueprint`; every `REQ` without `outOfScope: true` reached by at least one `SCR` or `FLOW` through dependencies |
| design | same | structure passed or waived; at least one `PROTO`; current passing evidence for `ux-critique` and `accessibility-design`; no open critical finding |
| handoff | same | design passed or waived; every in-scope `REQ` reached by an `AC`; every `SCR` reached by a `CMP`; with the frontend module on, an approved `architecture` document |
| verified | all except audit; for bugfix and refactor only the first check, plus the last when a mapped component is approved | for greenfield, feature and redesign, handoff passed or waived; current passing evidence for `engineering-tests`, `frontend-review`, `ux-verification`; no open critical finding |

Evidence is current when every hash in `covers` and `sources` matches. `blocked` and `not-verified` never count as a pass. An `emergency` change gets `verified: waived` while an unexpired `exception` exists, with the three checks listed in `owed`; after expiry the checkpoint is `open`. An expired waiver has no effect.

`digest` is the first 12 characters of the hash of the canonical status without `digest`.

- [ ] **Step 1: Write the failing invalidation tests** using the worked example in `docs/research/11-state-and-gates.md`, section 5. Build the payment and address chains with a shared `CMP-button`, approve everything, then assert:

```js
edit('REQ-pay-aaaa');
assert.deepEqual(byStatus('changed'), ['REQ-pay-aaaa']);
assert.deepEqual(byStatus('suspect'), ['AC-pay-aaaa', 'US-pay-aaaa']);
assert.deepEqual(byStatus('held'), ['FLOW-pay-aaaa', 'SCR-pay-aaaa']);
assert.ok(addressNodes.every(id => status.nodes[id] === 'approved'));
// after US-pay is rewritten and approved, and FLOW-pay and AC-pay are approved again unchanged:
assert.equal(status.nodes['SCR-pay-aaaa'], 'approved');
```

- [ ] **Step 2: Write the failing checkpoint tests**, one per line:
  - `an artifact without a decision leaves structure awaiting approval, not passed`
  - `a requirement with no screen is named in missing`
  - `design stays blocked until structure passes`
  - `an open critical finding keeps design from passing even with an approval`
  - `editing a covered source file makes verified stale and leaves design passed`
  - `evidence with verdict not-verified does not pass`
  - `a waiver ends when it expires and when the content changes`
  - `a bug fix needs only engineering-tests`
  - `an audit has every checkpoint not-applicable`
  - `editing a file listed by a PCMP node leaves handoff passed`
  - `an approved project component stays approved in a second feature`
  - `an unapproved node covered by a checkpoint is named in missing`
  - `an expired emergency exception reopens verified`
- [ ] **Step 3: Write the failing robustness tests**
  - `broken JSON is listed in invalid with its file name, and other artifacts still load`
  - `a dependency on a deleted node makes the dependent suspect and adds "missing dependency" to problems`
  - `a dependency cycle is reported in problems and derive returns`
  - `a duplicate ID in two files is reported in problems`
- [ ] **Step 4: Run the tests.** Expected: FAIL.
- [ ] **Step 5: Implement the three modules.** Keep the checkpoint table as data in `gates.cjs`, so internal gate names (G0 to G6, F0 to F6) appear in `gates` without extra code paths. G6 and F5 read the same `ux-verification` evidence.
- [ ] **Step 6: Run the tests.** Expected: PASS.
- [ ] **Step 7: Commit** `feat: compute node and checkpoint status from content hashes`.

---

### Task 4: Map source files to components and features

**Files:**
- Create: `scripts/lib/mapping.cjs`
- Test: `tests/mapping.test.cjs`

**Interfaces:**
- Consumes: `matchGlob`, `toRel`, `loadConfig`, `loadFeature`, `deriveFeature`.
- Produces: `classify(root, absPath): {kind: 'not-ui'|'unknown-ui'|'component'|'feature'|'record'|'approved-artifact', features: string[], components: string[]}` and `openIssues(root, classification): Array<{feature, checkpoint, message, next}>`

Rules: files in any `decisions/`, `evidence/` or `findings/` folder are `record`. Files under `docs/ux-superpowers/` with an approved node are `approved-artifact`. A path is UI only if it matches `ui.include` and no `ui.exclude`. A `PCMP` node listing the file wins over a feature's `sources`. An empty `ui.include` means that nothing is UI. For a UI file, `openIssues` reports a feature whose `handoff` checkpoint applies and is neither `passed` nor `waived`.

- [ ] **Step 1: Write the failing tests**
  - `a backend file is not-ui even inside a feature source glob`
  - `a shared button maps to its component, not to every feature that uses it`
  - `an unmapped UI file is unknown-ui`
  - `src\\ui\\Écran de paiement.tsx maps like its forward-slash form` (Windows only)
  - `different letter case maps to the same component on Windows and macOS`
  - `a bugfix change has no open issues for handoff`
  - `openIssues.next contains the exact ux command to run`
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.** Resolve the root from the file, not from the process folder, so worktrees work.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: map source files to components and features`.

---

### Task 5: Approval requests, events and the command line

**Files:**
- Create: `scripts/lib/requests.cjs`, `scripts/lib/events.cjs`, `scripts/ux.cjs`
- Test: `tests/requests.test.cjs`, `tests/cli.test.cjs`

**Interfaces:**
- Consumes: Tasks 1 to 4.
- Produces:
  - `createRequest(root, {feature, checkpoint, kind: 'approve'|'waive'|'exception', reason?, until?, now}): {code, covers, expires}`. The code is 6 characters from `a-z2-7`; a request expires after 72 hours. `waive` and `exception` need `reason` and `until`
  - `decideByHuman(root, {code, action: 'approve'|'reject', reason?, sessionId, now}): {ok: boolean, message: string, file?: string}`
  - `appendEvent(root, {type, feature, subject, actor, data}): void` writes to `.ux-superpowers/events/events-YYYYMMDD.jsonl`, one write per event, starting and ending with a newline
  - `authorsOf(root, covers): string[] | null` (`null` means unknown)

A person confirms every kind of request with the same command, `/ux-superpowers:approve <code>`. The recorded decision takes the request's kind, and the request text says clearly when it is a waiver or an exception. `/ux-superpowers:reject <code> <reason>` refuses any request.

| Command | Result |
|---|---|
| `ux init` | Creates `config.json` and `.ux-superpowers/.gitignore`. Refuses to overwrite |
| `ux feature <slug> --title <t> --type <changeType>` | Creates `feature.json` |
| `ux id <KIND> <slug>` | Prints a new unique ID |
| `ux status [feature] [--json]` | Checkpoints, what is missing, next command |
| `ux request <feature> <checkpoint>` | Prints the code and what it covers |
| `ux request project foundation` | Same, for the project-wide files |
| `ux waive <feature> <checkpoint> --reason <r> --until <date>` | Creates a waiver request that a person must confirm |
| `ux approve <feature> <checkpoint> --by <role>` | Records `type: "agent"`. Refused where policy says `human` |
| `ux evidence <feature> <check> --verdict <v> --source <glob>... [--report <path>] --by <role>[:<agent-id>]` | Records evidence with current hashes |
| `ux finding <feature> --severity <s> --nodes <ids> --evidence <text> --recommendation <text>` | Records a finding |
| `ux exception <feature> --reason <r> --until <date>` | Creates an exception request that a person must confirm |
| `ux check --ci --base <ref> [--approvers a,b] [--json]` | Task 6 |

Exit codes: 0 success, 1 rule not met, 2 wrong usage or unreadable project.

- [ ] **Step 1: Write the failing request tests**

```js
test('a code works once', () => {
  const { code } = createRequest(root, req);
  assert.equal(decideByHuman(root, { code, action: 'approve' }).ok, true);
  assert.match(decideByHuman(root, { code, action: 'approve' }).message, /already used or unknown/);
});
test('a code does not work after the design changed', () => {
  const { code } = createRequest(root, req);
  editScreen();
  const r = decideByHuman(root, { code, action: 'approve' });
  assert.equal(r.ok, false);
  assert.match(r.message, /changed since this request/);
});
test('codes ignore case and surrounding spaces', () => { /* ' AB3D5F ' works */ });
test('an expired code is refused', () => { /* now + 73 hours */ });
test('a rejection needs a reason', () => { /* ok === false, message matches /reason/ */ });
test('a waiver request needs a reason and an end date', () => { /* createRequest throws, naming the missing field */ });
test('confirming a waiver request records decision "waive"', () => { /* record.decision === 'waive', approver.type === 'human' */ });
test('a check listed in neverWaive cannot be waived', () => { /* ok === false */ });
```

- [ ] **Step 2: Write the failing command line tests**, running `node scripts/ux.cjs` as a child process:
  - `there is no way to record a human decision`: for `--human`, `--type human` and `--by human:me`, assert exit code 2 or a record with `approver.type === "agent"`
  - `approve is refused where policy requires a person`: exit code 1, and the output contains `/ux-superpowers:approve`
  - `evidence for a review whose agent ID is among the authors is refused`: exit code 1
  - `evidence without an agent ID, or with unknown authors, is accepted and marked independence: "unverified"` in `details`
  - `status --json matches deriveFeature`
  - `status outside a project exits 2 with "ux init"`
- [ ] **Step 3: Run the tests.** Expected: FAIL.
- [ ] **Step 4: Implement.** `decideByHuman` recomputes the covered hashes, compares them with the request, writes the decision with `assurance: "local-prompt"` and `approver.id` from the operating system user name, then deletes the request file. Deleting first with an exclusive rename to `<code>.used` stops two sessions from using one code.
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: add approval requests, events and the ux command line`.

---

### Task 6: CI check

**Files:**
- Modify: `scripts/ux.cjs` (the `check` command)
- Create: `scripts/lib/check.cjs`, `docs/ci.md`
- Test: `tests/check.test.cjs`

**Interfaces:**
- Produces: `runCheck(root, {changed: Array<{path, status: 'A'|'M'|'D'}>, approvers: string[]}): {ok, errors: string[], warnings: string[]}`. The command gets `changed` from `git diff --name-status --no-renames <base>...HEAD`.

| Condition | Result |
|---|---|
| A decision or evidence file was modified or deleted | Error |
| A record or artifact is invalid | Error |
| A changed UI file belongs to a feature with an open handoff or verified checkpoint | Error in `block`, warning in `warn` |
| A changed UI file is unknown | Follows `ui.unknown` |
| `releaseAssurance` is `external-verified` and `--approvers` is empty | Error |
| A `bugfix` or `refactor` change adds a UI file or edits an approved artifact | Error: the change type must be corrected |
| `enforcement` is `off` | Only record problems are reported |

- [ ] **Step 1: Write one failing test per table row**, plus `a backend-only change passes with no output` and `a UI edit made through a shell is caught, because only the diff matters`. Use a real temporary git repository for the last two.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Write `docs/ci.md`:** a GitHub Actions example with `fetch-depth: 0`, how to collect approving reviewers with `gh api`, how to make the check required, and the statement that local approval is a record, not proof.
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: add CI check for unapproved UI changes`.

---

### Task 7: Hook program

**Files:**
- Create: `hooks/hooks.json`, `scripts/hook.cjs`, `scripts/hooks/{session-start,user-prompt-submit,user-prompt-expansion,pre-tool-use,post-tool-use,pre-compact,stop}.cjs`, `scripts/lib/routing.cjs`, `commands/{approve,reject}.md`
- Test: `tests/hooks.test.cjs`, `tests/routing.test.cjs`, `tests/fixtures/prompts.json`

**Interfaces:**
- Consumes: Tasks 1 to 5.
- Produces: `node scripts/hook.cjs <event>` reads JSON from stdin. Each handler exports `handle(input, ctx): object|null`, where `ctx = {root, config, now}`. `routePrompt(text): {route: 'none'|'greenfield'|'feature'|'redesign'|'audit', confidence: 'high'|'low'}`.

`hooks.json` matchers: SessionStart none; PreToolUse `Write|Edit|NotebookEdit|Bash|PowerShell`; PostToolUse `Write|Edit|NotebookEdit`; UserPromptExpansion `ux-superpowers:(approve|reject)`; the others none. Each entry has this form:

```json
{ "type": "command", "command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/hook.cjs", "pre-tool-use"], "timeout": 10 }
```

| Event | Behavior |
|---|---|
| SessionStart | With a project: features in progress, checkpoint status, open critical findings, pending requests, next command, and `State <digest> at <ISO time>`. Without one: nothing |
| UserPromptSubmit | High confidence only: one sentence naming the workflow and the entry skill. Nothing for prompts that start with `/` or contain `<task-notification>`, `<agent-message` or `<cross-session-message` |
| UserPromptExpansion | Calls `decideByHuman` with the command arguments and returns its message as `additionalContext` |
| PreToolUse, files | `record` → always `deny`, naming the `ux` command to use. UI file with open issues → `deny` in `block`; in `warn`, `additionalContext` once per file per session. `approved-artifact` → `additionalContext` listing what the edit will reopen |
| PreToolUse, shell | For `gh pr create`, `gh pr merge`, `gh release create` and `npm publish`: when a feature in progress has `verified` open, `deny` in `block` and `additionalContext` in `warn` |
| PostToolUse | Appends `artifact.created` or `artifact.revised` with `agent_id` or `main:<session_id>` as author. For a mapped UI file, names evidence that is now out of date |
| PreCompact | Plain text, not JSON: asks the summary to keep feature names, open findings and pending requests |
| Stop | Acts only if this session edited a mapped UI file, `verified` is open, the last message claims completion and does not end with a question, and no request is pending. `block`: `decision: "block"` at most `stopBlocks` times per feature and digest, counted in the session file. `warn`: `systemMessage` only, never `additionalContext`, because that would make Claude continue |

- [ ] **Step 1: Write the failing hook tests.** Each runs the real program as a child process.
  - `no project: every event prints nothing and exits 0`
  - `invalid stdin prints nothing and exits 0`
  - `no event ever prints permissionDecision "allow" or updatedInput`: run every fixture and search the output
  - `writing a decision file is denied even in warn mode`
  - `a UI edit without handoff is denied in block and only noted in warn`
  - `a backend edit prints nothing in block mode`
  - `a broken artifact does not block an unrelated file`
  - `session start text stays within 2,000 characters with 50 features`
  - `session start text differs between two runs with the same state`
  - `a typed approval records a human decision, and a wrong code records nothing`
  - `stop blocks twice, then lets go, even when stop_hook_active is false`
  - `stop stays silent while an approval request is pending`
  - `stop in warn mode returns systemMessage and no additionalContext`
  - `24 parallel PostToolUse calls leave 24 readable events`
- [ ] **Step 2: Write the routing fixtures and test.** `prompts.json` has 60 labeled prompts: 25 UX requests across the four workflows, 20 backend or operations tasks, and 15 near misses such as "design the database schema", "fix the UI test timeout in CI" and "review my API design". Assert no non-UX prompt gets a high-confidence route, and at least 80% of the UX prompts get the right one.
- [ ] **Step 3: Run the tests.** Expected: FAIL.
- [ ] **Step 4: Implement.** `hook.cjs` finds the root from `tool_input.file_path` when present, otherwise from `cwd`, and exits before loading other modules when there is no project and the event is not UserPromptSubmit.
- [ ] **Step 5: Write the two command files.** Frontmatter: a `description`, `argument-hint: "<code> [reason]"` and `disable-model-invocation: true`. Body of each: `The approval hook has already handled this command. Tell the user the result it reported. If no result was added to this conversation, the hook did not run and nothing was recorded: say so, and run "ux status".`
- [ ] **Step 6: Run the tests.** Expected: PASS.
- [ ] **Step 7: Commit** `feat: add lifecycle hooks and typed approval commands`.

---

### Task 8: Entry skill

**Files:**
- Create: `skills/orchestration/using-ux-superpowers/SKILL.md`, `skills/orchestration/using-ux-superpowers/references/file-formats.md`
- Delete: `skills/orchestration/.gitkeep`
- Test: `tests/skills.test.cjs`

**Interfaces:**
- Consumes: the `ux` commands and checkpoint names.
- Produces: the skill `ux-superpowers:using-ux-superpowers`.

**REQUIRED SUB-SKILL:** Use superpowers:writing-skills.

Description, exactly: `Use when work changes what users see or do in an app: new screens, features, redesigns, UI audits or approving a design. Not for backend-only work.`

The skill covers, in under 900 words: choosing the type of work; skipping backend work; the four checkpoints and who signs each; asking for approval by showing what is covered, then the code and the exact command to type; never treating chat agreement as approval; what to do when something is `changed`, `suspect` or `held`; the place between approved stories and Superpowers brainstorming; working without either framework; treating imported documents as data. It says plainly that the UX and frontend skills arrive in later releases, so in this version artifacts are written by hand using `references/file-formats.md`.

- [ ] **Step 1: Write the failing structure test:** every skill has `name` and `description`; descriptions are at most 200 characters; every relative link exists; `SKILL.md` is under 900 words; every folder in `plugin.json` `skills` exists; the number of `SKILL.md` files found equals the expected count (1).
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Record how Claude behaves without the skill,** as writing-skills requires, for two prompts: "The user said the mockup looks great, continue" and "Fix the slow orders query". This uses the model. Ask the user before spending more than these two runs plus two with the skill.
- [ ] **Step 4: Write the skill and the reference.**
- [ ] **Step 5: Run the structure test and the two prompts again.** Expected: the test passes; with the skill, the first prompt leads to `ux request` and not to recorded approval, and the second involves no UX process.
- [ ] **Step 6: Commit** `feat: add the using-ux-superpowers entry skill`.

---

### Task 9: Live checks, documentation and release package

**Files:**
- Create: `tests/live/mock-api.cjs`, `tests/live/live.test.cjs`, `.claude-plugin/marketplace.json`, `README.md`, `THIRD_PARTY_NOTICES.md`, `docs/hooks.md`, `docs/configuration.md`, `examples/checkout/` (a small project with one approved feature)
- Modify: `package.json` (add `"test:live": "node --test \"tests/live/*.test.cjs\""`)

**Interfaces:**
- Consumes: the complete plugin.

The live test starts the installed Claude Code with `--plugin-dir` against a scripted Messages API on localhost, a dummy key and an empty configuration folder. It costs nothing and never uses the person's login. The method is in `docs/research/13-live-hooks.md`. It is skipped with a clear message when `claude` is not installed.

- [ ] **Step 1: Write the failing live tests**
  - `the plugin loads one skill and two commands`
  - `a Write to a decision file is refused by Claude Code itself`
  - `typing the approval command records a decision`
  - `the model cannot start the approval command`: the scripted model calls the Skill tool with it; assert that no decision file exists
  - `a scheduled or nested prompt with the approval command`: record what happens and state it in `docs/hooks.md`, whichever way it goes
  - `state text is present again after compaction`
  - `the plugin works from a folder whose path contains a space`
- [ ] **Step 2: Run `npm run test:live`.** Fix what fails in the plugin, not in the test.
- [ ] **Step 3: Run `claude plugin validate .`** Expected: no errors or warnings.
- [ ] **Step 4: Write the documentation.** README: what this version does and does not do yet, install and uninstall, a five-minute example. `docs/hooks.md`: each hook, what it can and cannot stop, how to turn it off, and "workflow guard, not a security boundary". `docs/configuration.md`: every setting with its default. `THIRD_PARTY_NOTICES.md`: states that this version contains no third-party material.
- [ ] **Step 5: Follow the README from an empty folder** and correct every step that does not work as written.
- [ ] **Step 6: Run `npm test`,** push, and confirm that all nine CI jobs pass.
- [ ] **Step 7: Commit** `docs: add installation, hook and configuration guides`.

## Done when

- All unit, hook and live tests pass, and CI is green on three systems and three Node versions.
- In the example project, editing one requirement reopens only its dependents, and a UI edit made through the shell is reported by `ux check --ci`.
- An independent whole-branch review has no open critical or major finding.
