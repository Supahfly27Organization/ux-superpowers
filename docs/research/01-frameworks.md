# 01 - Superpowers, Product Superpowers, Designpowers

Path keys (all citations are file:line in these trees):

| Key | Tree | Version / commit |
|---|---|---|
| SP6 | ~/.claude/plugins/cache/superpowers-marketplace/superpowers/6.4.2 | 6.4.2, 2026-09-25 |
| SP7 | ~/.claude/plugins/cache/claude-plugins-official/superpowers/7.0.2 | 7.0.2, 2026-11-03 (sha 22f0b46 in installed_plugins.json) |
| SPH | upstream/obra__superpowers | 7.1.0, HEAD 522986dabe61efd8bee711a6ffe30df679cf6195, 2026-12-11 |
| PS | .../cache/product-superpowers-marketplace/product-superpowers/1.0.0 = upstream/guhcostan__product-superpowers | 1.0.0, 9abac5e484c24651476a02beb9e1481afa60236f; installed copy equals clone (only line endings differ) |
| DP | .../cache/designpowers/designpowers/1.0.0 | 1.0.0, MC Dean |
| CC | scratchpad/docs/*.md | official Claude Code docs snapshot |

Which one runs here: ~/.claude/settings.json:86-88 has `superpowers@claude-plugins-official: false`,
`superpowers@superpowers-marketplace: true`, `product-superpowers: true`. So **6.4.2 is the globally active Superpowers**;
7.0.2 is installed but disabled in user settings (project settings can differ, not checked). Designpowers is installed for
one project only and is not in user enabledPlugins. superpowers-dev 6.2.0/6.3.0 are also cached.
=> Integration must work on 6.4.x, 7.0.x and 7.1.x. They differ in ways that matter (section 0).

---

## 0. Version differences that affect integration

| Area | 6.4.2 (active) | 7.0.2 | 7.1.0 (HEAD) | Consequence for us |
|---|---|---|---|---|
| using-superpowers SKILL.md | 3,179 chars | identical | identical | One routing contract to target |
| brainstorming flow | Three labelled paths: Spike / Bounded / Architectural (SP6 brainstorming:58-88) | Rebuilt: "First: What do you actually know?", approaches, design doc, approval (SP7 :17-40) | As 7.0 plus two shortcuts | Do not refer to path names; describe facts in the handoff |
| Does a small change get a design doc? | No. Bounded = in-chat design, no spec, no plan (:71-80) | Yes, a short one (:211-222) | No, if "the whole change fits in a message" (:42-47); also a "new standalone thing that fits in one file ... Build it" with no approval (:24-27) | Presence of a spec/plan file is not a reliable signal that UI work is starting |
| Reuse of settled decisions | "reflect that understanding instead of asking the same questions again" (:34-36) | "Never ask what the project or their context already answers, or reopen what they've already decided." (:48-50) | same (:58-60) | 7.x is much friendlier to a handoff |
| Spec check | Inline self-review (:246-254) | Builder check by a fresh subagent (:250-267, builder-check-prompt.md) | same | Run that same check on our handoff first |
| Terminal rule | "the ONLY skill you invoke after brainstorming is writing-plans" (:184-186) | "invoke superpowers:writing-plans and no other skill" (:281-282) | same (:319-320) | See section 3 |
| **task-brief contains plan header / Global Constraints?** | **No** (script prints only the task section) | **No** | Yes (`emit_preamble`; fix #2493, RELEASE-NOTES v7.1.0) | On 6.4.2 and 7.0.2 an implementer's brief file does not contain Global Constraints; the controller is only told in prose that a subagent needs them (SP6 SDD:271, SP7 SDD:224). UI values must be repeated in the task itself |
| Plan closing sections executed? | not mentioned | not mentioned | Yes (references/final-review.md:6-13, executing-plans:253-259) | Put UX verification in a numbered Task, not a trailing section |
| Branch guard (auto branch off main) | consent rule only | consent rule only | references/branch-guard.md | State must resolve across branches |
| Worktree base check | absent/older | older | verifies START_HEAD (using-git-worktrees:24-70) | Uncommitted gate state never reaches a new worktree in any version |
| SDD SKILL.md size | 32,358 chars | split into references | 19,865 chars | Upstream learned to stay under 20,000 (section 5) |
| SessionStart hook | bash, uses cat/dirname | POSIX sh, no PATH reliance | plus no forks, `powershell` key for Copilot | Copy the HEAD version of the runner pattern |

writing-plans: 6.4.2 and 7.0.2 are identical; HEAD changes three small lines (neutral executor header, no line numbers in
`Modify:`, no `feat:` prefix). verification-before-completion and test-driven-development: identical in all three.

---

## 1. Discovery and routing

### Superpowers
- hooks/hooks.json: one SessionStart entry, matcher `startup|clear|compact`, command
  `"${CLAUDE_PLUGIN_ROOT}/hooks/run-hook.cmd" session-start`, `"shell": "bash"`, `async: false` (HEAD adds a `powershell` key).
  Not matched: `resume`, `fork`.
- hooks/session-start reads skills/using-superpowers/SKILL.md, JSON-escapes it, wraps it as
  `<EXTREMELY_IMPORTANT>\nYou have superpowers.\n\n**Below is the full content of your 'superpowers:using-superpowers' skill ...`
  (SPH session-start:110) and emits `hookSpecificOutput.additionalContext` on Claude Code (:140-142).
- Injected size: **3,405 characters** (about 850 tokens), all three versions.
- Routing afterwards is model judgment over skill descriptions, pushed by the "1% chance" rule (using-superpowers:11), the
  "process skills come first" rule (:28) and "Let's build X -> superpowers:brainstorming first" (:30).
- `<SUBAGENT-STOP>` (:6-8) tells dispatched subagents to ignore the bootstrap.

### Product Superpowers
- Same hooks.json shape and matcher, **without** `"shell": "bash"`. session-start:25 wraps using-product-superpowers the same way.
- Injected size: **8,572 characters** (about 2,140 tokens). The body has a skill catalog table (:66-108), priority list
  (:110-122) and red flags. The installed copy has CRLF line endings (no .gitattributes in the repo), which adds about 160
  characters. I tested CRLF with my own small script in MSYS bash 5.2: it ran correctly, so this is cosmetic there.
- run-hook.cmd is the older heredoc polyglot (`: << 'CMDBLOCK'`). SPH docs/windows/polyglot-hooks.md documents why Superpowers
  dropped heredocs (bash >= 5.1 pipe deadlock on macOS) and does not read bash from the current directory.

### Designpowers
- hooks/session-start prints `{"role":"user","content":"EXTREMELY_IMPORTANT: ..."}`. That is not the Claude Code output schema.
  CC hooks.md:900-908: stdout that is a JSON object is read as JSON output, and only plain text is added as context. So by the docs
  this bootstrap delivers nothing on Claude Code (not executed, so not verified live). Even if delivered, the skill is 47,495
  characters against a 10,000 cap (CC hooks.md:1189-1192), so the model would see a 2,000-character preview.
  In practice routing depends on its aggressive description: "MUST run before any other Designpowers skill ... Triggers on ANY
  design-related message".
- run-hook.cmd is a bash script with a .cmd name and no batch half. It cannot work through cmd.exe.

### Both installed, and a third
- Matching hooks run in parallel (CC hooks.md:470); all `additionalContext` values are delivered (:1298); the 10,000 cap applies
  per string (:1191). Order is not something we may rely on.
- Today: 3,405 + 8,572 = **11,977 characters (about 3,000 tokens)** at startup, and again after every clear and compact.
- Both texts claim the same first slot. For "let's build feature X": Superpowers says brainstorming first (using-superpowers:30);
  Product Superpowers says "product-discovery first, then writing-prd, then user-story-writing" (using-product-superpowers:120).
  Both descriptions say "before". Nothing in either plugin resolves it; the model picks. **This conflict exists before we arrive.**
- A third "1% / ABSOLUTELY MUST" block adds a third claimant and dilutes all three. Recommendation:
  1. Do not inject using-ux-superpowers in full. Inject a short, state-derived text, budget **1,500 characters, hard cap 2,000**.
  2. Emit nothing (or one line) when the project has no UI signal and no UX state.
  3. Content is facts plus an ordering predicate, not a new supremacy claim: active feature, gate status, next UX step, and
     "order when several apply: product discovery/PRD/stories -> UX -> superpowers:brainstorming -> writing-plans".
  4. No "EXTREMELY_IMPORTANT" wrapper; no repeat of the 1% rule, since Superpowers already supplies it. When neither framework is
     installed, a slightly longer standalone text can be used.
  5. Include `resume` and `fork` in our matcher only to re-check state, because gate state can change between sessions.
- Second cost: the skill listing. Every skill name is always listed; descriptions are dropped, least-used first, once the listing
  passes 1% of the context window (CC skills.md:1088). Description totals: Superpowers 2,304 chars for 15 skills, Product
  Superpowers 2,115 for 18, Designpowers 10,301 for 36. Our 24 at the Superpowers average (about 150) cost about 3,700; at the
  Designpowers average (286) about 6,900. New skills have no usage history, so **ours are the ones dropped first**.
  Budget: 200 chars or less per description, trigger words first.

---

## 2. Artifact outputs and approval records

| Artifact | Path | Required content | Approval field in the template |
|---|---|---|---|
| Discovery (PS) | `docs/product-superpowers/discovery/YYYY-MM-DD-<topic>.md` (product-discovery:31,147) | `# [Topic] — Product Discovery`; Problem Statement, Desired Outcome, Jobs-to-be-Done, Research Findings, Opportunity Assessment, Validation Results, Recommendation, Open Questions (:149-179) | `**Status:** Approved / Needs More Research / Deprioritized` (:154) |
| **PRD (PS)** | `docs/product-superpowers/prds/YYYY-MM-DD-<feature-name>.md` (writing-prd:18) | PR/FAQ: press release, external FAQ, internal FAQ, success-metric table, assumptions/constraints/dependencies, open questions (:46-161). Alternatives: SVPG brief (:179-199), Shreyas Doshi (:205-222) | **None.** No status, date or ID line in any of the three formats |
| Stories (PS) | `docs/product-superpowers/stories/YYYY-MM-DD-<feature-name>-stories.md` (user-story-writing:16) | `**Based on PRD:** [link]`; `## Epic N`, `### Story N.M: title`, As a / I want to / So that, Priority, Estimate, Dependencies, Gherkin criteria, Edge Cases, Definition of Ready; Story Map; MVP Scope (:203-246) | `**Status:** Draft / Approved / In Progress` (:208) |
| Roadmap (PS) | `docs/product-superpowers/roadmaps/YYYY-QN-roadmap.md` | | `**Status:** Draft / In Review / Approved` (roadmapping:192) |
| **design-handoff (PS)** | **no output path, no template.** It is a nine-item checklist (design-handoff:12-24) | states, tokens, interactions, a11y, edge cases, assets, QA list, story-to-design table (:133-137), engineering review | only free text inside an example table cell, "v3 (approved May 20)" |
| PS plan | inline template (pm-autonomous-execution:67-91) | `## Task N`, Deliverable, Source, Output | none |
| Design doc / spec (SP) | `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, committed (SP6 :135,241; SPH :280-284) | 6.4.2: architecture, components, data flow, errors, testing. 7.x: intent and why, goals/non-goals/anti-goals, constraints, approaches, decided parts of the how, what is left to the builder (SP7 :231-239) | **None** |
| Plan (SP) | `docs/superpowers/plans/YYYY-MM-DD-<feature-name>.md` (writing-plans:16) | header + tasks, section 4 | none; `- [ ]` steps track progress |
| Ledger (SP) | `<repo>/.superpowers/sdd/<plan-basename>/progress.md`, git-ignored; first line `# SDD ledger — plan: <path>` (SPH SDD:116-126) | `Task <N>: complete (commits a..b, review clean)`, `Ruling: ...`, minors | none; **deleted at the end** (`rm -rf <workspace>`, SPH references/final-review.md:55, SP7 :45, SP6 SDD:483) |
| Briefs / reports (SP) | same dir, `task-N-brief.md`, `task-N-report.md` | RED/GREEN evidence, files, concerns | deleted with it |

No artifact in either framework uses YAML frontmatter. No artifact has requirement IDs; stories have positional numbers (`1.2`) only.

### Is approval machine-readable? No.
- Superpowers: approval is a conversation event at every stage. No file records it.
- Product Superpowers: approval is a conversation event ("Wait for the user's response ... Only proceed once the user approves",
  writing-prd:230). Discovery and stories have a Status line, but no step tells the agent to update it after approval, and the file
  is saved *before* the review gate (product-discovery:31-32). PRDs have no field at all.
- What real files look like (header lines only, from a project on this machine that used both plugins, <a local project>/docs):
  - PRD: `**Status:** Approved — 2026-07-23. Proceeding to user-story-writing.` The model invented the field.
  - Stories: `**Status:** Draft — pending review`, the template default.
  - Superpowers specs: 15 of 60 have a status line, in several spellings, including
    `Drafted from approved brainstorming session`, `Approved in conversation; pending written-spec review` and
    `Approved in brainstorming, pending spec review`. The last three contain "approved" but are not approved specs.
  - So a `/approved/i` match gives false positives, and a missing line proves nothing.

### G0 design that follows
1. **Discover** candidates: `docs/product-superpowers/prds/*.md`, `.../stories/*-stories.md`, plus a configurable glob and a direct
   path for non-PS projects. Link stories to PRD by the `**Based on PRD:**` line, falling back to the same `<feature>` slug.
2. **Classify the claim, never trust it**: `claims-approved` only if the status value starts with "Approved" and does not contain
   pending / draft / review / conversation / brainstorm; else `unclear`; else `none`.
3. **Record our own approval**: G0 passes only when our state holds an approval record: path, sha256, git commit if any, approver
   identity, approver type (human / policy), timestamp, evidence quote, scope. Ask the user once: "This PRD says Approved on <date>.
   Accept it as the baseline for UX?" A configured automated policy may accept `claims-approved`, recorded as type `policy`,
   source `document-claim`, never as a human.
4. **Invalidate by hash**: a changed PRD hash reopens G0 and its dependents. Compare normalised text (LF, trimmed) so that CRLF
   checkouts and edits to the Status line alone do not invalidate. The PRD Status line is edited by others, so exclude that line.
5. Assign our own requirement IDs (`REQ-…`) in our files that point to PRD heading + quote and to `Story 1.2`. Do not write IDs into
   their files.
6. Accept a feature request with no PRD (standalone mode) as a G0 input of kind `request`, with the same record.

---

## 3. Hard gates and terminal rules that collide

Exact lines, then how to slot in.

| # | Rule (quote) | Where | Collision |
|---|---|---|---|
| C1 | "\"Let's build X\" → superpowers:brainstorming first, then implementation skills." | using-superpowers:30 | Goes straight past UX |
| C2 | "You MUST use this before any creative work - creating features, building components, ..." | brainstorming:3 | Same first slot as our router |
| C3 | "Architectural: the ONLY skill you invoke after brainstorming is writing-plans — never frontend-design, mcp-builder, or any other implementation skill." and "Do NOT invoke any other skill. writing-plans is the next step." | SP6 brainstorming:184-186, 266 | No room for UX or frontend-architecture after the spec |
| C4 | "After the design doc is approved, the next step is the plan: invoke superpowers:writing-plans and no other skill." | SP7 :281-282; SPH :319-320 | same |
| C5 | "Building includes writing product code, scaffolding, installing dependencies, creating projects, and invoking an implementation skill." | SP7 :272-273; SPH :310-311 (SP6 :38-41 similar) | Prototype code or frontend skills before approval break the gate |
| C6 | "If the whole change fits in a message ... showing it is the design ... There's no design doc and no plan" and "A new standalone thing that fits in one file ... Build it" | SPH :24-27, 42-47 | UI change with no document for us to see |
| C7 | "Offer the visual companion (below) when the look itself is theirs to decide: something they'll look at: a screen, a page" | SP7 :169-177; SP6 :270-285 | Re-opens wireframes already approved |
| C8 | "Execute all tasks from the plan without stopping." "Four things stop you, and only these" | SPH SDD:17, 27-31 | A UX gate or design-change question in mid-run is not on the list; the controller is told to rule and continue |
| C9 | "The spec is the binding authority, the plan is its argument, and your judgment settles what neither answers." | SPH SDD:21-22 | A controller may "rule" a design deviation |
| C10 | "This process already provides every review seat the work gets; a reviewer you spawn duplicates one of them at full cost, and its verdict counts for nothing" | task-reviewer-prompt:57-63; implementer-prompt:52-62 | Conflicts with an extra frontend reviewer per task (F4) and with SubagentStop demands inside SDD |
| C11 | "Your review is read-only"; "Do not re-run the suite"; "it is your view of the change" (diff only) | task-reviewer-prompt:38-51, 71-80 | Task review cannot verify rendered UI. Those items come back as "⚠️ Cannot verify from diff" |
| C12 | "Do NOT invoke any PRD-writing skill, write any user story, or take any product-commitment action until you have completed discovery ... This applies to EVERY feature" and "A login button, a settings page, a minor UX tweak — all of them." | product-discovery:13, 18 | Small UX tweaks get full discovery |
| C13 | "invoke the **writing-prd** skill ... Do NOT invoke any other skill." | product-discovery:209 | UX research cannot sit between discovery and PRD |
| C14 | "invoke the **user-story-writing** skill ... Do NOT invoke any other skill." | writing-prd:234 | UX cannot start at PRD approval; must wait for stories |
| C15 | design-handoff "Use when preparing design specifications for engineering handoff and quality assurance"; triggers "handoff", "design specs", "ready for engineering" | PS design-handoff:3; using-product-superpowers:87 | Direct duplicate of ours |

**The free slot.** user-story-writing ends with a review prompt and **no** transition rule (:248-252). Its Definition of Ready has
"Design assets are available (if visual)" (:178). Product Superpowers never names a next skill after stories and never mentions
Superpowers. So UX goes *after stories approval and before superpowers:brainstorming*, and breaks no rule of either plugin.

### Slotting mechanisms, strongest first
1. **User instruction priority.** Both routers defer to it: "User instructions (CLAUDE.md, AGENTS.md, GEMINI.md, etc, direct requests)
   take precedence over skills" (using-superpowers:65); using-product-superpowers:20-26. Ship a snippet that the user adds, or that
   an init step adds after showing it and getting a yes. Never write it silently. Suggested text:
   > For work that changes what users see or do: after the PRD or stories are approved, use ux-superpowers:using-ux-superpowers
   > before superpowers:brainstorming. Brainstorming then takes the approved design handoff as given and settles only technical
   > questions. For design handoff use ux-superpowers:design-handoff, not product-superpowers:design-handoff.
2. **Hooks on the Skill tool.** Documented: PreToolUse with matcher `Skill` fires when Claude calls the tool, and
   UserPromptExpansion covers typed `/skill` (CC hooks.md:1722). PreToolUse can return `additionalContext` or `deny` (CC PreToolUse
   decision control). Proposed:
   - `superpowers:brainstorming` or `superpowers:writing-plans` on a UI feature with no G5: add context naming the missing gate and
     next step. Deny only when project policy is `enforce`, with an actionable reason.
   - same skills with G5 passed: add context with the handoff path and "design decisions are settled".
   - `product-superpowers:design-handoff`: add context pointing to ours.
   - `superpowers:subagent-driven-development` / `executing-plans`: last cheap place to check gates.
   This is deterministic, needs no edits to other plugins, and does not depend on hook order (multiple contexts are all delivered;
   deny wins).
3. **Descriptions** with an observable predicate, not a stronger "MUST": e.g. "Use when approved requirements or stories describe
   screens or user interactions and no approved design handoff exists yet, before planning the implementation".
4. **Document content.** Brainstorming 7.x reads "a spec, a plan, a handoff, files they pointed at" first (SP7 :44-50). The handoff
   carries the decisions (section 4).

### Per collision
- C1, C2, C6: mechanisms 1-3, plus the file-level PreToolUse gate for UI files as backstop. C6 is why the backstop is needed.
- C3, C4, C5: never insert anything after design-doc approval. **frontend-architecture (F0) and API/component contracts (F1) must
  finish before brainstorming**, as input, or be the technical content that brainstorming itself settles. Default: run
  frontend-architecture after G5; brainstorming then confirms it in its first message. ux prototype code stays outside product
  source and is labelled throwaway, which also matches the 7.x spike rule.
- C7: handoff says "The look is decided: <prototype ref>".
- C8, C9: **check gates before execution starts, not during it.** In mid-run a UI file-write deny should be rare (design tokens,
  protected contracts) and its reason must tell the implementer to report BLOCKED with the design-change request path. Handoff text
  states the ruling rule: "A deviation from an item in Decided is not yours to settle: build the approved design, or log
  `Ruling: DEVIATION <ID> …` and list it at the end." Our UX verification then turns those lines into findings.
- C10, C11: do not add a per-task reviewer. Map F4 onto the existing seats: feed our review criteria through Global Constraints and
  the task text, and add **one** independent frontend/UX review at branch level, dispatched by the controller as a numbered plan
  Task, not from inside an implementer. G6/F5 rendered-UI checks run there.
- C12: we do not fight it. For redesign/audit of existing UI, users can opt out by instruction (:26).
- C13, C14: UX research reads the discovery doc; new user evidence that changes requirements goes back to PS as a change request.
- C15: section 6.

### Conflict reporting
SessionStart can detect which plugins are enabled only by heuristics (enabledPlugins in settings files, `docs/superpowers`,
`docs/product-superpowers`). There is no documented API for a hook to list loaded plugins that I found (not exhaustively searched).

---

## 4. Execution, review, and the shape of our outputs

### How Superpowers runs
1. Plan header (writing-plans:54-90): agentic-workers note, **Goal**, **Architecture**, **Tech Stack**, **Spec:** path, then
   `## Global Constraints` ("one line each, with exact values copied verbatim from the spec") and `## Review Focus` (five uncovered
   input classes).
2. Task (writing-plans:94-138): `### Task N: Name`; **Files** (Create / Modify / Test); **Interfaces** (Consumes / Produces, exact
   signatures); `- [ ] **Step k:**` failing test, run + `Expected: FAIL`, implement signature, run + `Expected: PASS`, commit.
   The word `Task` plus an ID with a digit is parsed by script (SPH task-brief comment block).
3. SDD: pre-flight conflict table; per task a fresh implementer who reads only the brief; a reviewer who gets brief + report + diff +
   the constraints block; fix loop capped at five; final whole-branch review; ledger deleted; finishing-a-development-branch.
4. "Never make a subagent read the whole plan file" (SPH SDD:219-220). The implementer never sees the spec or our handoff unless the
   task names a path.
5. verification-before-completion: no claim without a fresh command run and read output (:16-36). "Requirements met: line-by-line
   checklist" (:48). It has no visual or a11y row and stores no evidence.

### Contract for our design-handoff
Keep the handoff separate from the Superpowers design doc: brainstorming writes its own spec, which links ours.

`docs/ux-superpowers/handoff/YYYY-MM-DD-<feature>-handoff.md` (committed), sections in this order:

1. **Status line and record**: `Approved (G5) by <who>, <date>. Record: <path>#<id>, sha256 …`. Human-readable copy; JSON is the truth.
2. **What, for whom, why, success measures**, with PRD and stories paths. 7.x brainstorming asks "why" if it is not stated
   (SP7 :66-68); stating it removes that question.
3. **Goals / Non-goals / Anti-goals / Constraints**: the same headings 7.x writes (SP7 :234-239).
4. **Decided (do not reopen)**: table of ID, decision, approver, source. Include the line "The look is decided; see <prototype>".
5. **Open for engineering**: explicit list of what brainstorming should settle (data, state, API, libraries, rollout). This gives
   brainstorming real work, so its approaches step is technical, not visual.
6. **Global Constraints (copy verbatim into the plan)**: one line each, exact values: token file path and rule, breakpoints, WCAG
   level, contrast and target sizes, browser/platform floors, copy rules, reduced motion, performance budgets.
7. **Screens and components**: index only; each in its own file `…/handoff/<feature>/SCR-xxx.md`, `CMP-xxx.md` with state matrix,
   tokens, exact copy, a11y semantics, responsive rules. Reason: task briefs must be able to name one small file.
8. **Acceptance criteria**: `UXAC-nnn | requirement/story | Given/When/Then | level (unit, component, e2e, visual, manual) |
   assertion | Run | Expected`. This maps one-to-one to a plan test step.
9. **Review Focus candidates**: up to five, for direct use in the plan header.
10. **Plan requirements**: (a) every UI task repeats its token names, copy, UXAC IDs and the path of its SCR/CMP file in its own text
    [needed because 6.4.2/7.0.2 briefs omit Global Constraints]; (b) the last numbered Task is "UX verification" with command and
    Expected; (c) deviation rule from section 3.
11. **Traceability** link to JSON.

Size target: main file under about 2,500 words; brainstorming reads all of it.

Before G5, run the 7.x builder check on it (SP7 builder-check-prompt.md: "Report only the questions you'd still need answered before you
could plan this well"). Zero important questions is a cheap, objective G5 criterion. It is a 23-line MIT prompt; adapt with attribution.

What still cannot be skipped: brainstorming will ask for approval of its design doc, writing-plans asks for plan review and executor
choice (:179-198). Those are Superpowers' own approvals. Do not try to suppress them; for autonomous mode, only a user instruction can.

### Contract for frontend outputs
- frontend-architecture: `docs/ux-superpowers/frontend/YYYY-MM-DD-<feature>-architecture.md` with file structure, component
  boundaries, exact component signatures. Feeds plan "File Structure" and **Interfaces**.
- API/component contracts as exact type signatures, so they can be pasted in Consumes/Produces.
- component-development, design-to-code, client-state-management etc. are *technique* skills used inside a task's steps. Subagents can
  invoke plugin skills via the Skill tool (CC sub-agents.md:308, 663). The task text must name them, for example "Use
  ux-superpowers:component-development for Step 3", since SUBAGENT-STOP removes the router from subagents.
- F2/F3 evidence: read from git and test runs; **copy** anything needed out of `.superpowers/sdd/` before the workspace is deleted.

### State location rules forced by this
- `.superpowers/` is theirs, git-ignored, and deleted. Never store our state there.
- Approvals must be committed, or resolvable from a worktree (via `git rev-parse --git-common-dir`). A new worktree has only committed
  files, so uncommitted approvals would make our own PreToolUse gate deny the implementer.
- finishing-a-development-branch (7.1) refuses cleanup while `git status --porcelain` lists files (SPH :16-27, 59-61). Untracked UX
  event logs in a worktree would block every cleanup. Either commit them or git-ignore them, and keep nothing irreplaceable ignored.

---

## 5. How they test

Superpowers (docs/testing.md; AGENTS.md "Eval harness"):
- `tests/`: deterministic. Hook output shape (tests/hooks/test-session-start.sh runs the hook under `env -i` and checks JSON shape
  per platform), Windows cmd dispatcher (tests/hooks/test-run-hook-cmd-windows.sh), shell lint, SKILL.md size under 20,000 bytes
  (tests/skill-size), no dev files inside skills (tests/skill-layout, because agents read pressure scenarios as live instructions),
  version consistency.
- `tests/explicit-skill-requests/run-test.sh`: `claude -p --plugin-dir ... --output-format stream-json`, greps for the Skill call
  `"skill":"([^"]*:)?NAME"` and warns on any tool use before it. Uses --dangerously-skip-permissions.
- `evals/`: separate repo prime-radiant-inc/superpowers-evals (Quorum), LLM actor plus judge plus deterministic post-checks; 3 to 30+
  minutes per scenario. **GitHub detects no license there**: method only, no copying.
- writing-skills method: baseline without the skill first; pressure scenarios with 3+ combined pressures; micro-tests of wording, 5+
  reps with a no-guidance control; read every flagged match by hand.
Product Superpowers: no tests at all. Designpowers: static grep checks (skill exists and is mentioned in the router) and prompt ->
skill fixtures.

Reuse:
| Take | From | How |
|---|---|---|
| Hook tests with `env -i`, JSON-shape checks, space-in-path and Windows cases | SPH tests/hooks | adapt, MIT |
| 20,000 byte ceiling, no dev files in skills/ | SPH tests/skill-size, skill-layout | adapt; reason: after compaction only the first 5,000 tokens of each skill are re-attached, 25,000 in total (CC skills.md:635) |
| Skill-trigger check with "no tool before Skill" | SPH run-test.sh | reimplement on `claude plugin eval` graders |
| Prompt -> expected-skill fixtures | DP tests/routing-fixtures.md | adapt, and add negative rows (backend-only prompts -> no UX skill) |
| RED/GREEN, pressure scenarios, micro-tests | writing-skills | invoke the skill during development |
| Runner | `claude plugin eval` (CC plugin-evals.md; needs 2.1.269+) | native no-plugin baseline and delta, so do not build a harness |
Required matrix for us: alone; with SP 6.4.2; with SP 7.x; with PS; with both. Whether `claude plugin eval` can load several plugins in
one run was not checked.

---

## 6. Name collisions

Scan of every SKILL.md in the plugin cache and in the upstream clones, by frontmatter name and directory name, for our 24 names:

| Our name | Exists in | Risk |
|---|---|---|
| **design-handoff** | **product-superpowers** (active here), designpowers, anthropics/knowledge-work-plugins `design` | High: same trigger words, always co-installed in the target setup |
| design-system | knowledge-work-plugins `design`, ui-ux-pro-max | Medium |
| accessibility-review | knowledge-work-plugins `design` | Medium |
| interaction-design | designpowers, cuellarfr (also the name of an Owl-Listener *plugin*) | Medium |
| usability-testing | designpowers | Low |
| ux-writing | Owl-Listener designer-toolkit, cuellarfr | Low |
| information-architecture | Owl-Listener ux-strategy | Low |
| ux-research | cuellarfr | Low |
| other 16 | none found | - |

No clash in either Superpowers with our other names. Our agents: DP has `accessibility-reviewer`, `design-critic`, not our names.

Effect of namespacing: plugin skills are always `/plugin:skill`, so nothing is overwritten (CC skills.md:236, 474). The bare `/name`
works only "unless another command already uses that name" (CC skills.md, after the command-name table). So with Product Superpowers
installed, bare `/design-handoff` is ambiguous and must not appear in our docs. The real problem is semantic: two skills with the same
job in one listing, chosen by description.

Recommendation:
- Always write fully qualified names in our skills, agents and hooks.
- Rename ours to **`ux-handoff`** (preferred). The spec fixes 24 names, so this needs the user's approval. If the name stays, the
  description must differ by predicate: "Use when an approved UX prototype and design system must become a verifiable engineering
  contract (ux-superpowers workflow)", plus the Skill-tool hook.
- Do not prefix the frontmatter `name` with the plugin name (versions 2.1.216-2.1.245 doubled it).

---

## 7. Records and verdicts

Scores: Cov coverage, Meth method, Out output completeness, Mnt maintenance, Lic, Sec, CC compatibility, Aut autonomy, Tok economy.
Sizes: words / chars / about tokens (chars/4), then references.

| Item | Size | Refs ~tok | Cov | Meth | Out | Mnt | Lic | Sec | CC | Aut | Tok | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| using-superpowers (7.1) | 492 / 3,180 / 795 | 4,409 | 4 | 5 | 3 | 5 | 5 | 5 | 5 | 4 | 5 | REFERENCE |
| hooks runner (run-hook.cmd, session-start) 7.1 | - | - | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | REFERENCE, or ADAPT if hooks are in bash |
| brainstorming (7.1) | 3,143 / 17,707 / 4,426 | 3,747 | 3 | 5 | 4 | 5 | 5 | 4 | 5 | 2 | 3 | OPTIONAL-INTEGRATION (+ ADAPT builder-check) |
| writing-plans | 1,637 / 10,289 / 2,572 | 0 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 3 | 4 | OPTIONAL-INTEGRATION |
| subagent-driven-development (7.1) | 2,928 / 19,865 / 4,966 | 8,227 | 4 | 5 | 4 | 5 | 5 | 4 | 5 | 5 | 3 | OPTIONAL-INTEGRATION; REFERENCE for ledger |
| writing-skills (7.1) | 2,423 / 16,720 / 4,180 | 20,580 | 5 | 5 | 4 | 5 | 5 | 5 | 5 | 4 | 3 | use as dev tool; REFERENCE |
| verification-before-completion | 580 / 3,598 / 899 | 0 | 3 | 5 | 2 | 5 | 5 | 5 | 5 | 5 | 5 | OPTIONAL-INTEGRATION; REFERENCE |
| PS design-handoff | 1,251 / 8,098 / 2,024 | 0 | 3 | 3 | 1 | 1 | 4 | 5 | 4 | 2 | 4 | REFERENCE |
| PS discovery + PRD + stories | about 4,630 words / 7,400 tok | 0 | 4 | 4 | 4 | 1 | 4 | 5 | 4 | 2 | 4 | OPTIONAL-INTEGRATION (consume files) |
| designpowers (whole) | 36 skills, 10 agents; router 6,944 / 45,234 / 11,308 | - | 4 | 4 | 3 | 4 | 5 | 3 | 1 | 3 | 1 | REFERENCE + selective ADAPT |

Reasons for 2 or lower:
- brainstorming autonomy 2: by design it stops for a human pick of approach and for doc approval.
- verification output 2: no stored evidence artifact.
- PS design-handoff output 1: no output path or template; maintenance 1: single day of commits (2026-05-26), 1 star, none since;
  autonomy 2: its last step is a human engineering review, with no recorded result.
- PS trio maintenance 1 as above; autonomy 2: three human approval stops, and it asks the user to run interviews.
- designpowers CC 1: SessionStart output is not in Claude Code's schema, .cmd runner has no batch half; tokens 1: 11,300-token router.

Common facts: Superpowers MIT (Copyright 2025 Jesse Vincent), no per-skill license files found, no third-party runtime dependencies in
skills, no network calls at session start. Its visual companion starts a local HTTP server. Product Superpowers MIT (Copyright 2026
Product Superpowers); plugin.json still says `github.com/your-org/...`; pm-autonomous-execution:120 names a skill that does not exist
(`pm-subagent-orchestration`). Designpowers MIT (Copyright 2026 MC Dean); 271 stars, pushed 2026-11-30.

### using-superpowers - REFERENCE
Reuse: SUBAGENT-STOP tag, the "user instructions win" line, short red-flag table, under 500 words, process-skill-first rule.
Do not copy the 1% rule: a UX router must also say when *not* to act (backend work, refactors), which that rule opposes.
Ours: predicate table (signal in repo or prompt -> workflow -> first skill) plus a bypass list. Keep under 500 words.

### brainstorming - OPTIONAL-INTEGRATION
Call when installed, after G5, for the technical design. Without Superpowers, use a small built-in "technical questions" step or stop
at the handoff. Adapt builder-check-prompt.md. Its interview style ("get them describing", play back in chunks, one question at a
time) is good method for ux-brief; reference it.

### writing-plans - OPTIONAL-INTEGRATION
The most valuable contract in the set: exact, stable across versions, script-parsed. Shape our outputs to it (section 4).

### subagent-driven-development - OPTIONAL-INTEGRATION, REFERENCE for design
Reuse ideas: append-only ledger with identity line; briefs and reports as files; `Ruling:` lines with cost if wrong; capped fix loop;
independent reviewer told not to trust the report; BASE commit recorded before work. Do not build a second executor.
Difference: our evidence has to outlive the run, theirs is deliberately scratch.

### writing-skills - dev tool, REFERENCE
Use directly while building the 24 skills. Its "NO SKILL WITHOUT A FAILING TEST FIRST" and "Do NOT create multiple skills in batch
without testing each" (section STOP) affect our plan: 24 skills means 24 baseline runs. Plan phases accordingly.
Its description rule (when to use, never a workflow summary) conflicts with descriptions that list what a skill produces; follow it.

### verification-before-completion - OPTIONAL-INTEGRATION, REFERENCE
Same principle for ux-verification. Add what it lacks: UI rows (states rendered, a11y scan, visual diff, keyboard walk) and stored,
hashed evidence. Our Stop gate should check evidence records and not restate its text.

### product-superpowers design-handoff - REFERENCE
Good: ten-state table (:30-41), edge-case table (:93-105), design QA list (:119-129), story/design/version/status table (:133-137).
Missing versus our target: output file, IDs, traceability, acceptance criteria that can be tested, approval record, verification,
Claude Design. WCAG reference is 2.1; use 2.2. Tokens are examples only. Write our own; the state and edge-case lists are common
knowledge, but credit if wording is kept. The product-manager side stays theirs.

### designpowers - REFERENCE, selective ADAPT, not a dependency
What it is: a complete design workflow (discovery, research, personas, strategy, taste, plan, UI, motion, content, critique, heuristic
evaluation, synthetic testing, debt register, handoff, verification), 10 agents, one shared `design-state.md`, outputs under
`docs/designpowers/{briefs,personas,research,strategy,plans,taste,handoff}/`.
**Overlap with our idea: high for the UX/UI half** (roughly 12-13 of our 17 UX skills have a counterpart; my estimate from names and
the files read, not a line-by-line comparison). It even positions itself as the design complement to Superpowers (README:240-242).

Where it stops short, which is our reason to exist:
- No enforcement. plugin.json says "enforced automatically", but the only hook is SessionStart, and it appears inert on Claude Code.
- Gates are prose. Approval is a cell in a Markdown table ("Approved"), with no approver, hash, version or invalidation.
- No IDs, schemas or traceability; one mutable state file, no concurrency control.
- No frontend engineering methodology, no Product Superpowers intake, no plan-shaped output for writing-plans, no Claude Design.
- Reviewer independence is by convention; no agent declares `tools`, so reviewers can edit.
- Persona-heavy output (bird banner, "babble" between agents) and default human pause at each handoff.

Worth adapting (MIT, keep the notice):
- design-handoff component spec template (:31-67) and decision/trade-off format (:69-75): the best base for our CMP/SCR files.
- design-critique severity scale (Critical/Major/Minor/Note with actions).
- design-debt register fields.
- design-md rules for treating imported design files as data, not instructions. Apply to every Claude Design import and PRD.
- Auto-mode safeguards: named conditions that force a human stop (good default escalation policy).
- synthetic-user-testing's limit statement: "Synthetic testing does not replace real usability testing."
- routing fixtures and the traced-run example that states what was and was not automated.
If installed together with ours: it triggers on "ANY design-related message". Detect and report the conflict; tell the user to
enable one per project.

---

## 8. Corrections to assumptions in our spec
1. "Receiving approved PRDs" (spec section 11): there is no approval to receive. G0 must create the record.
2. Lifecycle line in section 1 shows "UX Review -> Engineering Handoff -> Superpowers". Correct, but UX must start after *stories*,
   because PS forbids any other skill between PRD and stories.
3. F0 (frontend architecture) cannot sit between the Superpowers spec and the plan. It goes before brainstorming or inside it.
4. F4 "independent frontend review" duplicates SDD's task and final reviews if done per task. Make it one branch-level review.
5. Mid-run blocking gates fight SDD's continuous execution. Check at Skill invocation and before execution.
6. Evidence cannot be left in `.superpowers/sdd`; it is removed on success.
7. "design-handoff" name clash with a plugin we require to coexist with.
8. "Use the installed Superpowers methodology" means 6.4.2 here, not the clone's 7.1.0.
9. Spec section 3 cites Anthropic's design-handoff as the source; designpowers' template is another candidate. Compare in worker notes
   for knowledge-work-plugins.

## 9. Not verified
- No live session was run. Routing behaviour with two or three bootstraps is inferred from the texts.
- Designpowers hook inertness is from its output format and the docs, not from running it.
- Project-level settings that may enable 7.0.2 or designpowers.
- PS hook behaviour on Windows without Git Bash.
- Skill files of PS not listed above were only searched, not read in full; of designpowers I read the router (in part), handoff,
  state, critique, plans, verification, design-md (in part), hooks and scripts, and agent headers.
- Quorum repo: only its file list and metadata.
