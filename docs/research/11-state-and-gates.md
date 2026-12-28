# 11. State core and gates (draft for human approval)

Status: design draft. Nothing here is implemented. Written 2026-12-28 from the two specs, the installed Superpowers 6.4.2 and
Product Superpowers 1.0.0 skill files, and a local experiment (section 10).

**[A-n]** marks an assumption about Claude Code hook behavior, to be checked against the platform research. They are listed in section 12.

## 0. The proposal in one page

1. **Do not store gate status. Compute it.** Gate status is a pure function of four inputs: artifact content, immutable decision
   files, evidence records and policy. Every approval records the hashes of what was approved. If the content changes, by any route
   (Claude, an editor, `git merge`, `git checkout`), the approval stops matching. No hook has to notice.
2. **Commit artifacts, and one immutable file per decision or evidence record.** Never commit a shared mutable state file.
3. **Keep local runtime state disposable**: an append-only event log for orchestrators and a derived cache for hook speed. Deleting
   both loses no approval.
4. **No lock is needed in normal operation.** Immutable records and appends do not collide.
5. **Invalidate with early cutoff.** A changed requirement makes its direct dependents *suspect*. Things further down are only
   *held*, and clear by themselves if the middle layer turns out not to change.
6. **14 gates, at most 3 human signatures per feature by default.** The other gates are computed from evidence. G6 and F5 are one record.
7. **On a developer's machine, human approval can be recorded but not proven.** Real enforcement needs CI plus an approval from a
   credential the agent does not hold.

```mermaid
flowchart LR
  subgraph committed["Committed to git"]
    ART[Artifacts: Markdown and JSON]
    DEC[Decision files, immutable]
    EVD[Evidence records, immutable]
    POL[Policy config]
  end
  subgraph local["Local, gitignored, disposable"]
    CACHE[Derived cache]
    LOG[events-DATE.jsonl]
    RAW[Raw screenshots, traces]
  end
  ART & DEC & EVD & POL --> D{{derive: pure function}}
  D --> CACHE
  D --> ST[Gate status]
  ST --> HOOK[Claude Code adapter]
  ST --> CLI[CLI: status, approve, check]
  ST --> CI[CI check, no cache]
  CLI --> DEC
  HOOK --> LOG
  CLI --> LOG
  LOG --> ORCH[External orchestrator]
  EVD -. hash of .-> RAW
```

The core is `derive()` plus the record schemas. Claude hooks, CI and any orchestrator are adapters over the same CLI and module.
Nothing in the core refers to Claude, Claude Design or a session.

## 1. File layout

### Options compared

| | One state JSON | One file per record | Append-only event log with derived state |
|---|---|---|---|
| Parallel writers, no lock | Loses updates (measured: 1,721 of 1,800) | None lost | None lost |
| Parallel writers, with lock | Correct but slow (p95 927 ms) | No lock needed | No lock needed |
| Two branches approve different features | Conflict, file does not parse (measured) | Clean merge (measured) | Conflict (measured); clean only with `merge=union` (measured) |
| Edit made outside Claude | State is silently wrong | Detected by hash | Missed: no event was written |
| Killed holder | Orphan lock | Orphan `.tmp` file, harmless | Nothing left behind |
| Reviewable in a PR | Poor, unrelated changes mixed | Good, one file is one decision | Medium |
| Cost | Whole file rewritten | Many small files, slower cold read (1,000 records: 146 ms) | Must be replayed; needs compaction |

**Recommendation: one file per record for everything committed, and an append-only log for local events only.** The log is
telemetry, not the source of truth. A pure event-sourced design is rejected: artifacts change outside our writers, so a log can
never be complete.

### Layout

It follows the sibling plugins, which use `docs/superpowers/`, `docs/product-superpowers/` and a gitignored `.superpowers/`.

```text
docs/ux-superpowers/                      COMMITTED
  config.json                             policy, UI globs, approver list, CI expectations
  project/
    design-system.json  tokens.json  components.json  frontend-architecture.md
    decisions/                            project-scoped decisions (F0, design system)
  features/<feature-slug>/
    feature.json                          id, active change, module set, source globs, upstream document refs
    brief.md  blueprint.md  flows.json  flows.md  screens.json  copy.json  handoff.json ...
    decisions/<time36>-<hash12>.json      approve | reject | reaffirm | waive | revoke | exception
    evidence/<time36>-<hash12>.json       test, review, verification summaries plus hashes of raw files
    findings/<id>.json                    one file per finding
.ux-superpowers/                          LOCAL, holds its own .gitignore containing "*"
  cache/<feature-slug>.json               derived, safe to delete
  events/events-20261228.jsonl            append-only
  requests/<id>.json                      pending approval requests
  sessions/<session-id>.json              active feature, stop-block counters
  raw/<sha256>.png|zip                    large evidence, addressed by content
```

Machine-readable files are **JSON, not YAML**. Node has no YAML parser in its standard library, and hooks may not install one.

### Features, changes, branches, worktrees

- **Feature** is a long-lived area (`checkout`). **Change** is one unit of work on it, with a type (`feature`, `redesign`, `bugfix`,
  `refactor`, `emergency`). Approvals belong to feature content. The change type decides which gates matter. The spec has no such
  split, and without it "every bug fix needs a design cycle" is hard to avoid.
- **Worktrees**: a new worktree has the committed files and none of the gitignored ones (measured). That is correct here: the cache
  rebuilds. Each worktree has its own event log. An orchestrator sets `UX_SUPERPOWERS_EVENTS_DIR` to collect them in one place.
  Pending approval requests do not cross worktrees.
- The root is found by walking up from the edited file to `docs/ux-superpowers/config.json`, not from the process working directory.
  No `git` process is started in a hook.
- **Merge semantics come free from hashes.** Each side's decisions arrive as added files. If only one side changed `screens.json`,
  the merged content equals an approved version and stays approved. If both changed it, the merged content matches neither approval
  and must be reviewed again. That is the right answer.
- Git conflicts can still occur inside an artifact edited on both branches. That is a real conflict and should be resolved by a person.
- Uncommitted decisions exist only locally. CI sees only what was committed.

## 2. Artifact model

### Ids

`<KIND>-<slug>-<rand4>`, for example `SCR-payment-k7q2`. Kinds: REQ, US, FLOW, SCR, CMP (design component), PCMP (production
component), API, AC, TASK, TEST, FND (finding), EV (evidence).

- The four random base-32 characters are there for branches. Sequential numbers (`SCR-012`) collide when two branches allocate the next one.
- Ids never change and are never reused. Titles may change. Splitting creates new ids with `replaces: [old]`. Deleting leaves a tombstone.
- Upstream items keep their own label as an alias qualified by document: `{"alias": "US-003", "source": "docs/product-superpowers/stories/2026-…md"}`.
  Those labels are not guaranteed unique across files.

### Node, revision, hash

An artifact file holds one or more **nodes**, each with an id. Node content is hashed, not the file, so editing one screen does not
disturb the others in `screens.json`.

- `own(n)` = SHA-256 of the canonical JSON (sorted keys) of the node's **material** fields, including its dependency ids.
- `content(n)` = SHA-256 of everything. It differs from `own` only when an editorial field changed.
- `rev` is a display number only: the count of distinct `own` values in decisions. It is never used for a decision. Two branches can
  both produce "rev 4"; they cannot produce the same hash for different content.
- Text is normalised before hashing: CRLF to LF, Unicode NFC, trailing whitespace removed. **This is required on Windows**: the same
  commit gave different raw SHA-256 values under `core.autocrlf=true` and `false` (measured). Binary files are hashed raw.

### Dependencies

There is one edge rule, stored on the dependent: *"if the target changes, I become suspect"*. This is not the same as the
traceability chain in the spec. The chain reads Screen → Component, but the effect of a change runs the other way: changing a shared
button affects every screen that uses it, while changing a screen does not affect the button. The chain is a query over the same
edges, not a second graph.

### Material or editorial

Decided by schema, never by a model:

| Content | Rule |
|---|---|
| JSON node | Every field is material unless the schema marks it `"x-ux-editorial": true` (notes, rationale, author comments) |
| Unknown JSON field | Material |
| Markdown | Everything is material except whitespace, HTML comments and sections listed as editorial in that artifact's schema (for example "Changelog", "Notes") |
| Binary (screenshot, export) | Any byte change is material |
| Adding or removing a dependency | Material |

The cost is that a typo fix in a brief is material. The answer is a cheap **reaffirm** decision that carries approval to the new hash,
with the diff shown. What must not exist is a way for the author to declare their own change "editorial" and skip that step.
Limit: a person can write a real requirement in an editorial section. No deterministic rule can catch that. Reviewers see editorial
diffs in the next review.

## 3. Gates

### Node status

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> approved: approve decision covers own hash and dependency hashes
  approved --> changed: own hash differs
  approved --> suspect: a direct dependency's hash differs
  approved --> held: an upstream node is not approved
  held --> approved: upstream settles and direct dependencies are unchanged
  suspect --> approved: reaffirm, content unchanged
  suspect --> changed: content edited
  changed --> approved: approve
  draft --> rejected: reject decision
  changed --> rejected: reject decision
  suspect --> rejected: reject decision
  rejected --> changed: content edited
```

These are computed labels, not stored transitions. `approved` includes "covered by an active waiver", which is shown separately in reports.

### Gate status

```mermaid
stateDiagram-v2
  [*] --> not_applicable: workflow or module excludes it
  [*] --> blocked: a prerequisite gate has not passed
  blocked --> open: prerequisites pass
  open --> awaiting_approval: schema valid, required fields present, evidence present
  open --> passed: policy needs no signature and evidence is sufficient
  awaiting_approval --> passed: valid approval for current hashes
  awaiting_approval --> rejected: reject decision with findings
  rejected --> open: covered content changed
  passed --> stale: covered content or evidence input changed
  stale --> awaiting_approval: evidence refreshed
  stale --> passed: reaffirm, or evidence rerun and good
  open --> waived: human waiver
  awaiting_approval --> waived: human waiver
  waived --> open: waiver expired, or covered content changed
```

A gate passes when all of these hold: prerequisites passed or waived; every node in its scope exists and is schema-valid; every node is
approved at its current hash (or the machine evidence is current); no open critical finding in scope; approver rules met. A file that
merely exists leaves the gate `open`.

### The gates

| Gate | Needs first | Evidence | Default approver |
|---|---|---|---|
| G0 requirements accepted | none | Approved PRD or stories (by reference and hash), or a short local requirement list | Human. Imported if the upstream document records approval, otherwise one confirmation |
| G1 brief and blueprint | G0 | Valid brief and blueprint; every requirement maps to a screen or flow, or is marked out of scope | Human, combined with G2 on small features |
| G2 IA, flows, wireframes | G1 | Flows cover happy, alternative and failure paths; state matrix has no empty cell; no unresolved structural question | Human |
| G4 independent reviews | G2 and a frozen prototype candidate | Review records from reviewers who did not author it; each required review type present; no open critical | None: computed |
| G3 visual system and prototype | **G4** (see below) | Prototype manifest with a content hash; tokens and components valid | Human |
| G5 handoff accepted | G3, F0 when the frontend module is on | Every AC is verifiable and traced; source globs set; component contracts complete | Receiving engineer or planner agent, by policy |
| F0 frontend architecture | G0 | Architecture document or detected conventions | Human, **once per project**, then reused |
| F1 contracts available | G5, F0 | Component contracts (already in G5) plus API contract and design-to-production component map | None: computed |
| F2 implementation complete | F1 | Every contract component maps to an existing file; build and type check pass; mapped tasks closed | None: computed |
| F3 engineering tests passed | F2 | Machine test report for the current source hash | None: computed |
| F4 independent frontend review | F2 | Review record covering the frontend checklist; reviewer is not the author | Agent allowed |
| F5 = G6 implementation matches design | F3, G5 | Verification record: AC results, state screenshots, accessibility, responsive, reviewed visual differences | Agent runs it; human optional |
| F6 release evidence complete | F3, F4, F5 | None of its own: a roll-up | None. A human release sign-off can be switched on |

```mermaid
flowchart LR
  G0 --> G1 --> G2 --> G4 --> G3 --> G5 --> F1 --> F2 --> F3 --> V["F5 = G6"] --> F6
  G0 --> F0 --> G5
  F2 --> F4 --> F6
  F3 --> F6
  classDef human fill:#fde68a,stroke:#92400e,color:#111
  class G0,G1,G2,G3,F0 human
```

Yellow gates take a human signature by default. For a feature in an existing project, G0 is normally imported and F0 already exists,
which leaves G1, G2 and G3. Policy can merge G1 and G2 for small features.

### Overlaps resolved

| Overlap | Resolution |
|---|---|
| **G6 and F5** | The same check on the same subject. One record, `check: "ux-verification"`. G6 and F5 are two names that read it. Design module alone shows G6; with the frontend module it shows F5. Never run or approved twice |
| **G3 and G4 order** | The spec lists prototype approval before the independent review. A critical finding would then void a signature just given. Proposed: reviews first, then one human signature that sees them. Numbers are kept, order changes. **Needs a human decision** |
| **F3 and Superpowers TDD / verification** | Superpowers decides how tests are written and run. F3 runs nothing if a report exists for the current source hash, whoever ran it. In Superpowers 6.4.2 the subagent workflow keeps test evidence in reports under the gitignored `.superpowers/sdd/`, which is neither durable nor machine-verified, so F3 needs a capture step: `ux evidence run -- npm test` stores command, exit code, report hash and source hash |
| **F3 and F5** | One test run, two questions. F3 asks "did the suite pass". F5 asks "does each AC and each state have passing evidence". Visual and accessibility tests run once and are tagged with AC ids |
| **F4 and Superpowers code review** | Superpowers reviews general quality and spec compliance. F4 needs only the frontend lens: design system, accessibility semantics, rendering cost, state handling, client security. Preferred: add that checklist to the one final review. If that is not possible, a second reviewer is told to skip general code quality. Superpowers' files are not modified |
| **G5 and F1** | Component contracts are approved once, in G5. F1 checks they still match and adds the API contract and component map. No signature |
| **F0 and Superpowers design approval** | If a Superpowers design document covering frontend architecture was approved, a decision points to that file and hash. The user is not asked twice |
| **G4 and F5 accessibility** | Not duplicates: one checks the design, the other the running application |
| **F2** | "Implementation completed" is a claim. It becomes a computed check, and the agent's statement counts for nothing |

### Which gates apply

R required, C conditional, I imported or reused, - not applied.

| Workflow | G0 | G1 | G2 | G3 | G4 | G5 | F0 | F1 | F2 | F3 | F4 | F5/G6 | F6 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Greenfield | R | R | R | R | R | R | R | R | R | R | R | R | R |
| New feature | I | R | R | C1 | R | R | I | R | R | R | R | R | R |
| Redesign | R2 | R | R | R | R | R | I | R | R | R | R | R | R |
| Audit | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Design module alone | I | R | R | R | R | R | - | - | - | - | - | C3 | - |
| Frontend module alone | - | - | - | - | - | - | I | R4 | R | R | R | C4 | R |
| Single skill invoked | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Bug fix | - | - | - | - | - | - | - | - | - | R | R5 | C6 | C |
| Refactor | - | - | - | - | - | - | - | - | - | R | R5 | C6 | C |
| Emergency exception | - | - | - | - | - | - | - | - | - | owed | owed | owed | - |
| Backend only | - | - | - | - | - | - | - | - | - | - | - | - | - |

1. Only if the feature adds a component, a token or a visual pattern. Otherwise the approved design system stands.
2. G0 for a redesign is the baseline audit plus stated goals.
3. If an implementation exists to check.
4. Without an approved design, component contracts are written by the frontend module, and F5 checks user-supplied acceptance criteria.
   The report says "no approved design baseline".
5. Superpowers' normal review satisfies it.
6. Only for mapped components with approved contracts, and only their AC. A fix that brings code back to the approved design needs no
   design approval. If the fix must change a contract, that node becomes `changed` and only its gates reopen.

An audit produces findings, not approvals. A change declared `bugfix` or `refactor` that edits contract nodes, or creates new files under
the UI globs, is reported as mis-typed and must be re-declared. The agent picks the type, so this check matters.

**Emergency**: an `exception` decision records reason, scope, person and due date. It lets the write and release through at once, then
leaves F3, F4 and F5 *owed*. Overdue debt blocks the next normal release of that feature, never the hotfix.

## 4. Approval records

```json
{
  "schema": "ux/decision@1",
  "decision": "approve",
  "gate": "G3",
  "feature": "checkout",
  "covers": { "SCR-pay-k7q2": { "own": "9c1f…", "deps": { "CMP-button-a3dd": "77e0…" } } },
  "evidence": ["evidence/m4x…-1fa2….json"],
  "approver": { "type": "human", "id": "github:someone", "assurance": "local-prompt" },
  "authors_of_covered": ["agent:ui-designer/8f21"],
  "supersedes": [],
  "comment": "",
  "at": "2026-12-28T16:20:00Z"
}
```

`covers` carries the artifact version and scope the spec asks for. The file name contains a hash of the content, so a later edit to a
decision is detectable. Decisions are never edited, only superseded or revoked by another decision.

### Who approved: the recording channel decides, not the caller

| Channel | `type` recorded | Assurance | What defeats it |
|---|---|---|---|
| Agent runs `ux approve` or writes the file | always `agent` | none | n/a |
| Human types an approval phrase with the request code; the prompt hook records it [A-1] | `human` | `local-prompt` | Any process running as the user: editing the file, starting a nested headless session |
| Approving PR review by a listed account, read by CI | `human` | `external-verified` | An agent holding that person's token |
| CI test or scan job | `automation` | `external-verified` | Edits to the workflow file |

Rules: the CLI has no `--type human` option. The approval request contains a random code and the list of hashes. "Looks good" in chat is
not an approval; the skill asks for the coded phrase. A `human` record without a matching channel trace is treated as `agent` and flagged.

### Prevented or only detected

On a developer's machine the agent has the user's rights. It can write any file, set `git config user.name`, use an unlocked signing key
or a logged-in `gh`. Local HMACs, hash chains and signed records do not fix this, because the key is readable by the same user.

- **Prevented in ordinary use** (accident and shortcut-taking): agent approvals being labelled human through the CLI; direct edits of
  `decisions/` with the edit tools [A-2]; self-approval by the recorded author.
- **Detected, usually**: changed decision files (hash mismatch); human records with no trace; shell writes to `decisions/`, found on the
  next check rather than blocked, since pattern-matching shell commands is leaky.
- **Not detected locally**: an agent that forges the record and the trace together.
- **Enforced only outside**: branch protection with a required CI check, plus an approving review from an account the agent cannot use.
  Recommended wording for the docs: "workflow guard, not a security boundary".

### Author and reviewer separation

Each node revision records its producer (agent role, run id, session) at write time [A-3]. A review counts for G4 or F4 only if the
reviewer's run id is not among the authors, its role is a reviewer role, and it started with a fresh context. Edits with no recorded
producer give "independence unverified": a warning by default, a failure under `strict`. Two runs of the same model share blind spots, so
this is procedural independence, not a second opinion in the human sense.

### Reject, waive, reapprove

- **Reject** needs at least one finding. The gate stays rejected until the covered content changes. For the same hashes, reject beats
  approve, unless the approval names the rejection in `supersedes` and comes from a human. This stops repeated asking until someone
  says yes, and it needs no clock, so branch clock skew does not matter.
- **Waive** needs gate or check, scope, reason, human approver and expiry. It is bound to hashes, so it ends when the content changes.
  Critical findings can be waived only by a human, one by one. Policy can list checks that cannot be waived.
- **Reapprove** covers only changed and suspect nodes. **Reaffirm** is approval of unchanged or trivially changed content, with the diff shown.
- **Revoke** withdraws an approval without a content change.

## 5. Selective invalidation

Status of node `n` with its last approval `a`:

1. `own(n) ≠ a.own` → **changed**
2. a direct dependency's current `own` differs from `a.deps` → **suspect**
3. any dependency is not approved → **held** (nothing to do here yet)
4. otherwise → **approved**

The early cutoff is in rules 2 and 3: a node must be looked at only if something it *directly* reads really changed.

### Worked example (run as a small script; output matches)

```mermaid
flowchart LR
  REQp[REQ-pay] --> USp[US-pay] --> FLp[FLOW-pay] --> SCp[SCR-pay] --> ACp[AC-pay] --> EVp[EV-pay]
  REQp --> ACp
  REQa[REQ-addr] --> USa[US-addr] --> FLa[FLOW-addr] --> SCa[SCR-addr] --> ACa[AC-addr] --> EVa[EV-addr]
  REQa --> ACa
  BTN[CMP-button] --> SCp
  BTN --> SCa
  BTN --> PF[CMP-payform] --> SCp
  S1[src/PayForm.tsx] --> EVp
  S2[src/AddressForm.tsx] --> EVa
```

| Step | Changed | Suspect (review now) | Held (wait) |
|---|---|---|---|
| 1. `REQ-pay` edited | REQ-pay | US-pay, AC-pay | FLOW-pay, SCR-pay, EV-pay |
| 2. REQ-pay approved, US-pay rewritten and approved | | FLOW-pay, AC-pay | SCR-pay, EV-pay |
| 3. FLOW-pay reviewed, no change needed, reaffirmed | | AC-pay | EV-pay |
| 4. AC-pay reaffirmed | | | |
| 5. Later, `src/PayForm.tsx` edited | the file | EV-pay (rerun F3, F5) | |
| 6. Later, shared `CMP-button` changed | CMP-button | CMP-payform, SCR-pay, SCR-addr | AC-pay, AC-addr, EV-pay, EV-addr |

- The address chain is untouched in steps 1 to 5.
- In steps 1 to 4 the payment screen never needed a new approval. Plain transitive invalidation would have dropped all 6 nodes.
- In step 5 a **code** change invalidates **evidence**, not the design approval. If the code no longer matches the design, F5 fails and
  a finding or a design-change request is opened. See contradiction 1 in section 11.
- Evidence depends on source hashes, so test results expire when the code they tested changes.
- The gate effect follows from scope. After step 1, G0 to G5 are not passed for the payment nodes, so writes to `src/PayForm.tsx` are
  gated and writes to `src/AddressForm.tsx` are not.

## 6. From source file to feature

`config.json` lists UI globs (the frontend profile proposes them, a person confirms). `feature.json` lists source globs, and each
production component lists its files. `handoff.json` must contain these, so the mapping exists before the first UI file does.

```mermaid
flowchart TD
  F[Edited path, relative to worktree root] --> A{config.json exists?}
  A -- no --> OK[allow, silent]
  A -- yes --> B{matches UI globs and no exclude glob?}
  B -- no --> OK
  B -- yes --> C{owned by a component?}
  C -- yes --> G[check that component's nodes]
  C -- no --> D{matches a feature glob?}
  D -- one or more --> G2[check those features]
  D -- none --> E[unknown UI file: allow, warn once per session, list in CI report]
  G & G2 --> H{open change allows it?}
  H -- yes --> OK
  H -- no --> X[deny with gate, missing item and next command]
```

- **Default when the mapping is missing: allow and report.** Blocking on missing data would stop backend work and teach people to
  uninstall the plugin. `unknown_ui: "deny"` is available for strict teams.
- Globs are by directory, never by extension only. In .NET MAUI and WPF, `.cs` is both view code and backend.
- A file shared by several features (a common button) is checked against its component contract, not against every feature's gates.
- Match on normalised paths: forward slashes, case-insensitive on Windows and macOS, resolved from the file's own worktree. Generated
  files, tests and stories are excluded by default.
- Shell commands, code generators and other editors bypass path checks. The CI check maps the whole diff and is the real safety net.
- No import-graph analysis in the first version. It is slow in a hook and framework-specific.

## 7. Events and policy

One JSON object per line. Each append is a single write that starts and ends with a newline (blank lines are ignored), so a torn line
cannot damage the next one.

```json
{"schema":"ux/event@1","id":"6b1f0c…","type":"gate.passed","at":"2026-12-28T16:20:01.120Z","feature":"checkout",
 "change":"CHG-guest-pay-x1p9","subject":{"gate":"G3","digest":"51ab…"},"actor":{"type":"human","id":"github:someone"},
 "run":"…","data":{"decision":"decisions/m4x…json"}}
```

| Spec event | Type | Emitted by |
|---|---|---|
| Workflow started / paused / completed | `workflow.started` `.paused` `.completed` | CLI, stop handler |
| Skill started | `skill.started` | adapter, best effort [A-4] |
| Artifact created / revised | `artifact.created` `.revised` | derive, on a hash change |
| Review requested / passed / failed | `review.requested` `.passed` `.failed` | CLI |
| Approval required | `approval.required` | derive |
| Gate passed / invalidated | `gate.passed` `.invalidated` | derive, on a status change |

**The 12 are not enough for an orchestrator.** It cannot see a rejection, a waiver or a failure. Add `approval.recorded` (approve, reject,
waive, revoke), `evidence.recorded`, `exception.opened`, `escalation.raised` and `workflow.failed`.

Delivery is at least once. The event id is a hash of type, subject, digest and the previous event id for that subject, so two
processes that notice the same change normally write the same id and consumers drop one, while a gate that passes, falls and passes again at
the same content still gets distinct ids. The cursor is file name plus byte offset. Files rotate by date in the name, so
rotation needs no lock. **An orchestrator must treat events as hints and `ux status --json` as the truth.**

```json
{
  "schema": "ux/config@1",
  "enforcement": "warn",
  "ui": { "include": ["src/ui/**"], "exclude": ["**/*.test.*"], "unknown_ui": "warn" },
  "approvals": {
    "default": { "G1": "human", "G2": "human", "G3": "human", "G5": "agent", "F4": "agent" },
    "min_assurance": { "G3": "local-prompt", "release": "external-verified" },
    "approvers": { "G3": ["github:someone"] },
    "never_waive": ["secrets-in-client-code"]
  },
  "retries": { "review_cycles": 3, "evidence_runs": 3, "stop_blocks": 2 },
  "timeouts": { "approval": "72h", "review": "30m", "evidence_run": "20m" },
  "on_limit": "escalate",
  "escalation": { "to": "human", "command": null }
}
```

- `enforcement` is `off`, `warn` or `block`. Recommended start: `warn`.
- **Retries** are counted per gate and subject since the last human decision, from committed review records where possible. At the limit the
  gate goes to `escalated` in reports, the workflow pauses with a stored blocker, and the agent may stop.
- **Stop handler**: block at most `stop_blocks` times for the same blocker, respect `stop_hook_active` [A-5], and never block when a request
  for a human is pending.
- **Timeouts** are evaluated when something asks (hook, CLI, orchestrator poll). There is no daemon, so nothing fires on its own. An
  approval timeout escalates. It never approves.
- A fully autonomous factory may set approvers to `agent`. Records then say `agent`, and reports show which gates no human saw.

## 8. Concurrency

**Principle: avoid shared mutable files, so that there is nothing to lock.**

| Data | Write method | Why it is safe |
|---|---|---|
| Decision, evidence, finding | Write `name.tmp` in the same directory, fsync, rename to a unique content-hashed name | No two writers share a target; readers ignore `.tmp` |
| Event | One append-mode write | No interleaving seen in the test (section 10) |
| Cache | Temp file, then rename; on failure skip it | Keyed by input hashes; a stale or missing cache is recomputed |
| Artifact (`screens.json`) | The agent's own edit | Two agents editing one artifact is a planning error. The CLI refuses a write if the hash changed since it was read |
| Session file | Same as cache | One session owns it |

- **Windows**: `rename` over a file that another process has open fails with `EPERM`. Retry with jittered backoff, about 60 tries at most.
  Unique targets avoid it almost entirely. Never hold a read handle longer than one `readFileSync`.
- **macOS and Linux**: rename should be atomic and append-mode writes positioned atomically on a local file system. **Not tested here.**
  Network drives, OneDrive or Dropbox folders and WSL `/mnt/c` are also untested. Document local disk as a requirement.
- **Durability**: append plus fsync cost 1.2 ms (median) here, cheap enough for decisions. Events need none.
- **Crash recovery**: delete `.tmp` files older than an hour. Drop an unparsable last event line. Delete a cache that does not parse. A
  decision file that does not match its name's hash is ignored and reported.

**If a lock is ever needed** (for example a future compaction step), use this protocol, which was tested:

1. Write a private file with pid and token, then `linkSync` it to `lock`. The lock appears with its content already in place.
2. If the lock exists and its pid is dead, create `claim-<token of the dead lock>` with the exclusive flag. Only the one process that
   succeeds may delete the dead lock.
3. Never use "looks stale, so delete it". In the test this recorded 54 overlap violations across 1,260 critical sections.
4. After a bounded wait, fail with the lock path and `ux doctor` as advice. In a hook: allow and warn.

Limits: a reused pid makes a dead lock look alive until the timeout, pids mean nothing across machines or containers, and a crash between
steps 2 and 3 leaves a claim file that `ux doctor` clears.

`node:sqlite` was measured too. It is correct and reads fast, but it prints an experimental warning in Node 22.19, cannot be merged by git,
and had the worst first-write latency when 40 processes opened it at once. Not recommended now.

## 9. Smallest useful version, and what looks over-built

### First version

1. `feature.json`, `config.json`, file-level hashing (no node graph yet), decision files.
2. A CLI with `status`, `approve`, `reject`, `check --ci`, using only the Node standard library.
3. Four checkpoints: **G2** (structure), **G3** (visual, after review), **G5** (handoff), **F5/G6** (verified).
4. One dispatcher for the pre-write check in `warn` mode, and a prompt handler that records human approval.
5. A CI job that runs `check --ci` on the diff.

This already answers: was this design approved, by whom, is it still the same design, and was the build checked against it? File-level
hashing over-invalidates; the node graph fixes that and should come second. Then the event log, retries and escalation, when a real
orchestrator exists to use them.

### What looks over-built

| Item | Why |
|---|---|
| 14 gates | Five need no signature and two are the same check. Users should see 4 to 6 checkpoints, with gate numbers as internal detail |
| 20 hook responsibilities | Three check completion (task gate, stop gate, acceptance gate) and two check release. With derived status they are one function called from several events |
| `ux-change-detector` and `ux-artifact-tracker` as state writers | A hook misses edits made in editors, shells and merges. Deriving from hashes makes both optional notifiers |
| F2 as a gate | Not verifiable beyond what F3 and F5 already show |
| Ten-link traceability, maintained by hand | It will rot. Start with REQ → SCR → AC → evidence plus component-to-file, and add links when something consumes them |
| 19 artifact types with schemas at once | Schemas should come first for the artifacts that gates read: feature, flows, screens, components, handoff, decision, evidence, finding |
| Definition of Done requiring E2E, performance budgets and visual review on every task | Right for a release, wrong for a small task. Apply per change type |
| Factory features (agent roles, timeouts, escalation) before a factory exists | No consumer to validate them against. Keep the `status --json` contract and defer the rest |

## 10. Experiment

Machine: Windows 11 Pro 26100, Ryzen 7 3800X (16 threads), NVMe NTFS, Defender real-time protection **on**, Node 22.19.0. Other agents were
running on the machine, so absolute times are noisy. Records are about 300 bytes. Scripts and raw output:
`<scratch>/work-11/` (`strat.cjs`, `run.cjs`, `crash.cjs`, `cold.cjs`, `sim.cjs`, `res-*.txt`).

### Sustained: 24 writers × 25 writes, 4 readers, 3 rounds (1,800 writes)

| Strategy | Lost updates | Corrupt reads | Rename EPERM (all retried) | Write p50 / p95 / max ms |
|---|---|---|---|---|
| A. JSON in place, no lock | **1,800 (file destroyed in 3 of 3 rounds)** | 56 of 100 reader reads; 1,563 writer reads | n/a | 1.4 / 26 / 40 |
| B. JSON, temp + rename, no lock | **1,721** | 0 | **5,160** | 8.8 / 464 / 1,942 |
| C. JSON, lock + temp + rename | 0 | 0 | 28, plus 5 EPERM on the lock | 14.7 / 927 / **8,739** |
| D. Append to one JSONL | 0 | 0 | n/a | 5.1 / 6.6 / 11 |
| E. One file per record | 0 | 0 | 0 | 21 / 31 / 234 |
| F. `node:sqlite` WAL | 0 | 0 | n/a | 0.1 / 15 / 1,317 |

B is the trap: every file is valid and every write reports success, yet 96% of updates vanish. No EBUSY was seen in any run, and no rename
failed for good after retries.

### Hook-like: 40 processes, one write each, 5 rounds (200 writes)

| Strategy | Lost | Corrupt reads | Rename EPERM | Write p50 / p95 / max ms |
|---|---|---|---|---|
| A | 185 | 7 reader, 16 writer | n/a | 17 / 36 / 48 |
| B | 195 | 0 | 723 | 88 / 235 / 335 |
| C | 0 | 0 | 0 | 323 / 607 / 687 |
| **D** | 0 | 0 | n/a | **10 / 19 / 24** |
| **E** | 0 | 0 | 0 | **31 / 62 / 74** |
| F | 0 | 0 | n/a | 452 / 2,154 / 2,702 |

### Other results

- **Append size**: 24 processes, lines of 300 B, 8 KB, 64 KB and 1 MB: no torn or mixed line (480, 480, 480 and 120 lines).
- **Killed writers** (96 kills per strategy): C, D and E lost no acknowledged write. C left an orphan lock in **8 of 8** rounds, E left 65
  `.tmp` files, D left nothing. A was unreadable in 8 of 8 rounds. These were process kills, not power loss.
  E ran without the fsync recommended in section 8 (fsync adds about 1 ms), and the leading-newline rule for events was not part of the test.
- **Stale lock takeover** (24 processes, 6 rounds, about 100 crashes): naive "dead pid, so delete" recorded **54 mutual exclusion violations in
  1,260 sections**, and 84 in 1,058 with the race widened (one overlap can be counted by both processes). The claim protocol: **0 in 1,032 and 0 in 1,167**, no timeouts.
- **Git**: single state JSON conflicted and did not parse; JSONL conflicted without `merge=union` and merged with it; one file per decision
  merged cleanly. Whether hosted merge buttons honour `merge=union` was not checked.

### Cold start, 40 runs each

| Case | p50 / p95 ms |
|---|---|
| `node empty.cjs` | 47 / 51 |
| `node empty.mjs` | 51 / 58 |
| CJS with fs, path, crypto | 52 / 54 |
| CJS, 200 KB bundle; same with compile cache | 58 / 61; 54 / 57 |
| Bypass path (config check, exit) | 48 / 51 |
| Cached status check, 100 / 1,000 / 5,000 records | 50 / 50 / 52 (p50) |
| Full derive, 100 / 1,000 / 5,000 records plus 100 artifacts | 75 / 146 / 454 (p50) |
| Through `cmd /c` | 63 / 70 |
| 1 / 3 / 6 / 24 Node processes at once, until all finish | 51 / 59 / 80 / 223 (p50) |

Consequences: about **50 ms per hook process is unavoidable** with Node. Ship CommonJS in one file and exit early for non-UI paths. Use one
dispatcher per event rather than one process per responsibility: if handlers run in parallel [A-6] three cost only 8 ms more in wall time,
but if they run in sequence they cost about 150 ms. The cache matters from a few hundred records on. Launching through
Git Bash raised the median from 47 to 79 ms (p95 89), so start `node` directly where the platform allows it.

## 11. Spec contradictions and gaps

1. **Extension §6 against §8.** §6 says an implementation change affecting an approved experience invalidates the *design* approvals. §8 says a
   deviating implementation yields a finding and must not alter the design source of truth. Proposed: code changes invalidate evidence
   (F3, F4, F5) only. Design approval falls only when design content changes.
2. **G3 before G4** in the gate list, so a human signs the prototype before the independent review exists.
3. **G6 and F5** are the same check.
4. **Traceability**: the extension's chain drops *Acceptance criteria*, which the main spec has and which `design-handoff` depends on. As the
   extension takes precedence, they would vanish. Proposed: keep them between Screen or Component and Test.
5. **Critical findings**: "must block", "waivers must be explicit" and "no unresolved critical findings remain" do not say whether a critical
   can be waived. Proposed: by a human only, one at a time, with an expiry.
6. **"Prevent" wording** for reviewer impersonation and self-approval cannot be met on a developer's machine. It should say "detect locally,
   enforce in CI".
7. **JSON or YAML** conflicts with "no automatic dependency installation", unless a YAML parser is bundled. Use JSON.
8. **Bug fixes**: the implementation gate has no exemption in the main spec, and the extension gives one without saying how a bug fix is
   recognised. The change type fills that gap.
9. **G0 and standalone use**: the plugin must work without Product Superpowers, but G0 assumes accepted product requirements. A short local
   list is the fallback.
10. **"Either module" of three**: orchestration cannot be useful without one of the other two. The state core should be a shared base.
11. **The 12 events** have no approval recorded, rejection, waiver or failure.
12. **Timeouts** need something running. Without a daemon they are checked lazily.

## 12. Assumptions about Claude Code to verify

| | Assumption | If false |
|---|---|---|
| A-1 | The prompt-submit hook receives the user's literal text and is not triggered by the model's own output or by subagents | Local human approval falls to "none"; use PR review only |
| A-2 | A pre-tool hook can deny edit tools by path | Decision files are only checked afterwards |
| A-3 | Hook input identifies the subagent or run that makes an edit | Author and reviewer separation rests on self-report; default to "unverified" |
| A-4 | Skill invocation is visible to a hook | `skill.started` comes from the skill's own first step, unreliably |
| A-5 | `stop_hook_active` behaves as the spec describes | The stored block counter alone prevents loops |
| A-6 | Matching handlers of one event run in parallel | One dispatcher becomes mandatory for latency |
| A-7 | A `node` binary is on the hook's path on users' machines | The whole runtime choice changes; the hook must fail open with a clear message |
| A-8 | Hooks run inside worktrees with paths that lead to that worktree | Root detection needs another source |

## 13. Decisions needed from the human

1. Reviews before the prototype signature (G4 before G3)? Recommended: yes.
2. Code changes invalidate evidence only, not design approval? Recommended: yes.
3. Default enforcement at first install: `warn` or `block`? Recommended: `warn`.
4. Accept that local human approval is not proof, and require PR approval in CI for release? Recommended: yes, optional for solo users. A solo
   developer usually cannot approve their own PR, so they stay at `local-prompt`.
5. Which gates take a human signature by default? Recommended: G1, G2, G3, with G1 and G2 merged for small features, plus F0 once per project.
6. Commit location: visible `docs/ux-superpowers/` as the sibling plugins do, or a hidden folder? Recommended: visible.
7. Minimum Node version, and whether Node may be required at all (A-7).
8. Start with the four-checkpoint version in section 9, or build all 14 gates at once? Recommended: four.
