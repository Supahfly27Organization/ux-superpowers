# 03 - Design methodology projects: Intent, Impeccable, gstack, UI/UX Pro Max

Method: files read as data, no upstream script run, nothing installed. "File says" is cited; lines marked **Judgment** are mine.
Paths are relative to each clone in `scratchpad/upstream/`. Est. tokens = characters / 4.
Score order: coverage / method / output completeness / maintenance / licensing clarity / security / Claude Code compatibility / autonomy / token economy.

| Clone | Commit | Version | License of repo | Activity |
|---|---|---|---|---|
| ghaida__intent | 1c892613256656df4afe90c220774562ebc7b8d8 | 1.7.6 | CC0-1.0 | pushed 2026-12-11; one contributor (379 commits); 328 stars |
| pbakaus__impeccable | 4216d6b1d942f86182a098b63badabaff4019138 | skill 4.13.21 (4.13.22 released 2026-12-28), engine 0.1.56 | Apache-2.0 + NOTICE.md | near-daily changes; 132,004 stars |
| garrytan__gstack | 02281892935757bbb16d7a8b1ab6a279b01f538d | 1.116.0.0 | MIT + NOTICE.md (Apache-2.0 and MIT parts) | daily; 146,158 stars |
| nextlevelbuilder__ui-ux-pro-max-skill | 336a501bafa5d34c3d91f39b45d35636d410252b | 2.15.0 | MIT, plus Apache/OFL parts | daily; 174,391 stars, 230 open issues |

## 1. Is critique independent, and are findings structured?

| Project | Who reviews | Independent of the designer? | Severity | Evidence field | IDs |
|---|---|---|---|---|---|
| Intent `evaluate` / agent `vigil` | Same context, by default | **No.** No fresh-context wording found by grep in evaluate, vigil, README. vigil has Write/Edit and also owns `fortify` | Critical/Major/Minor/Cosmetic; verdict words Holds/Strained/Broken (evaluate/SKILL.md:97) | No field. Prose: What happens / Why it matters / Breaks / Change (:218-258) | None; numbers and severity codes are banned from deliverables (intent/SKILL.md:96) |
| Impeccable `critique` | Two isolated subagents: A = design review, B = detector and browser (reference/critique.md:8, 29-34, 58) | **Mostly.** Assessors are fresh, but the parent synthesizes and labels detector false positives (:81). If the parent designed the page, that step is not independent. Degraded runs must say so on line 1 (:9). Native platforms run A alone in the current context (:27) | P0-P3 (:209-211), Nielsen 0-4 | "Where" column only; no required screenshot or measurement per finding | F1, F2... per run (:54, :140); not project-stable |
| Impeccable `impeccable-finish-reviewer` agent | Fresh agent, `disallowedTools: Write, Edit, NotebookEdit` (plugin/agents/impeccable-finish-reviewer.md:4) | **Yes, best of the four.** | Dispositions recapture/rebuild/fix/ship (:35) | **Yes**: captures must exist and be valid before any other check (:23) | Region ids |
| gstack `plan-design-review` | Main context; also edits the plan it reviews | **No.** Opt-in outside voices: Codex and a fresh Claude subagent told "You have NOT seen any prior review" (SKILL.md:491, 598-599) | critical/high/medium, outside voices only (:607); passes rated 0-10 | None | None |
| UI/UX Pro Max | None; checklist self-review | **No** | Severity column on guideline rows, not findings | None | Row numbers |

**Judgment.** No project has a machine-readable finding schema linking finding -> screen ID -> evidence file -> confidence -> rationale -> status. We write it. Combine Impeccable's two isolated assessors, the finish-reviewer's read-only tools and evidence-first check, and Intent's four-part prose. Synthesis must also run outside the designer's context.

---

## 2. Intent (ghaida__intent)

**License.** `LICENSE` is the full, unmodified CC0 1.0 text; README.md:121 and plugin.json agree. I found no exceptions, NOTICE or third-party attributions. CC0 does not grant trademark or patent rights (LICENSE 4a), so do not reuse the "Intent" name or agent names as branding. Attribution is optional; I recommend crediting anyway.

**All 18 skills exist** under `skills/<name>/SKILL.md`: articulate, blueprint, evaluate, fortify, include, intent, investigate, journey, localize, measure, organize, philosopher, present, specify, storytelling, strategize, transpose, wireframe. All seven named in our spec (strategize, blueprint, organize, journey, fortify, wireframe, evaluate) are present. Six agents: ember, noor, wren, vigil, rune, sage. No hooks.json.

**How skills pass artifacts.** By files in the working directory, named by kind and subject (`brief-<topic>.md`, `journey-<topic>.html`, `sitemap-<x>.html`, `wireframes-<topic>.html`, `states-<x>.md`, `evaluation-<x>.md`), plus `decisions.md` and `handoff/README.md`. No IDs, schema or state file. The closest thing to traceability is `specify`'s one-row-per-screen table (skills/specify/SKILL.md:112, 132): screen, wireframe, journey step, IA node, blueprint touchpoint, states, copy.

**Conflict with our spec.** intent/SKILL.md:81-96 ("The work has no narrator") removes finding numbers, severity codes, catalog codes and provenance marks from deliverables. Our spec requires IDs, evidence labels and flagged assumptions. Do not import this rule; it is repeated across the family, so strip it when adapting.

**Common to every Intent skill.** Security: prose only, no scripts needed. Autonomy: most skills open with questions or an "Ask first" step (journey:61, wireframe:178), so replace those with brief lookups plus recorded assumptions. Claude Code: valid frontmatter with extra `version` and `user-invocable`. Bus factor of one, so vendor rather than track.

| Skill | Words / tokens | Scores | Verdict |
|---|---|---|---|
| strategize | 3867 / 6572 | 3/4/3/4/5/5/5/2/2 | ADAPT, trimmed |
| blueprint | 4384 / 7879 | 2/4/3/4/5/5/5/3/2 | REFERENCE |
| organize | 4992 / 8868 | 4/5/4/4/5/5/5/3/2 | ADAPT |
| journey | 4810 / 8383 | 4/4/3/4/5/5/5/2/2 | ADAPT |
| fortify | 3647 / 5867 | 4/5/4/4/5/5/5/4/3 | ADAPT |
| wireframe | 7546 / 12440 + ~28K kit | 5/5/5/4/5/5/5/2/1 | ADAPT the method |
| articulate | 4402 / 7032 | 4/4/4/4/5/5/5/3/2 | ADAPT |
| evaluate | 4163 / 6994 | 3/4/3/4/5/5/5/4/2 | ADAPT |
| investigate | 4440 / 7544 | 4/5/4/4/5/5/5/3/2 | ADAPT |
| specify | 2136 / 3206 | 3/4/4/4/5/5/5/4/4 | REFERENCE (table, readiness gate) |
| include | 4806 / 8164 | 4/4/4/4/5/5/5/4/2 | ADAPT parts |
| localize | 2688 / 4820 | 4/4/3/4/5/5/5/4/3 | ADAPT parts |
| transpose | 2485 / 4258 | 3/4/3/4/5/5/5/4/3 | REFERENCE |
| measure | 3193 / 5351 | 3/4/3/4/5/5/5/3/2 | REFERENCE (success criteria) |
| intent (router) | 8139 / 13687 + ~32K refs | 3/4/2/4/5/5/5/2/1 | REFERENCE |
| philosopher, storytelling, present | not sized here | not scored | REJECT: outside our targets |

Low-score reasons. Token economy 2: 6-9K tokens each, much of it repeated family and voice prose. Wireframe 1: the HTML kit is embedded in every artifact. Router 1: size. Autonomy 2: stops to ask first. Blueprint coverage 2: wrong kind of blueprint (below). Router output 2: routes work, produces no artifact of its own.

- **strategize -> ux-brief.** Reuse: brief template (Context, Gap, Opportunity, Goals, Constraints, Principles, Assumptions with risk / why it matters / what would show it wrong, Phase 1 scope) and strategic anti-patterns. Drop market sizing and competitor work, which belong to product discovery. Gaps: platforms, measurable success criteria, risk register, requirement IDs.
- **blueprint -> ux-blueprint. Mismatch.** It is a *service* blueprint: frontstage/backstage/support lanes, dependencies, failure modes. It puts "screen-by-screen user flow design" out of scope (blueprint/SKILL.md:584-585) and says to resist jumping to screen design (:622). It yields no screen inventory. Reuse: dependency table, failure table, actor ownership.
- **organize -> information-architecture.** Reuse: navigation pattern trade-offs, taxonomy rules, label tests, four wayfinding questions, IA research methods, six output documents. Gaps: role-based navigation, native/desktop conventions, IDs, machine-readable tree.
- **journey -> user-flow-design.** Reuse: variations by user/device/entry/market, save-resume-expire-re-enter, multichannel handoff. Gaps: output is an HTML diagram; no Mermaid and no machine-readable flow.
- **fortify -> interaction-design.** Reuse: state catalog (Default, Empty, Loading, Partial, Error, Success, Offline, Disabled, Overflow), three questions per state, state inventory with severity, recovery patterns, stress prompts, latency thresholds. Gaps: permission-denied is only a kind of error; no destructive-action state; keyboard and focus live in `include`.
- **wireframe -> wireframe-design.** Reuse: fidelity ladder (thumbnails, full-page grayscale, prototype view), zoning, layout patterns with failure conditions, content first, annotation rules, refusal of styling. Kit is CC0 with no external dependency, but heavy: write a smaller one or inject it by script so the model never emits it.
- **articulate / localize -> ux-writing.** Reuse: voice framework, three-part error message, empty-state types, CTA hierarchy; localize for expansion and RTL.
- **evaluate -> ux-critique, ux-verification.** Reuse: Nielsen violations, four-question cognitive walkthrough with Pass/Hesitation/Failure (:139), estimates labelled as estimates (:187), positive findings section.
- **investigate -> usability-testing.** This, not `evaluate`, owns usability test planning (investigate/SKILL.md:115-150, template at :303). Severity is rated independently by two people (:138). Also observer notes, ethics, and an Observation / Inference / Implication report.
- **include -> interaction-design, ux-verification.** Reuse: keyboard navigation map (:125, :231), screen reader flow (:107, :226), audit by WCAG principle (:214).
- **intent router.** Worth copying: loop-back rules (named trigger, human checkpoint, budget of two backward transitions, written exit condition) and the anti-pattern catalog as a critique reference. Do not copy the ASCII banner.

---

## 3. Impeccable (pbakaus__impeccable)

**Structure.** `skill/` is the source; `plugin/` and the harness folders are generated, and the clone's `plugin/` copy lags `skill/`. One installed skill, `plugin/skills/impeccable/SKILL.md` (1036 words, ~1970 tokens), routes to `reference/*.md` (~93K tokens in total, loaded per command).

**What "Impeccable Critique" is today.** Not a separate skill. It is the command `/impeccable critique <target>`: `reference/critique.md` (3013 words, ~5160 tokens) plus `reference/critique-rubric.md` (3075 words, ~5110 tokens). It judges built pages or code. It does not review wireframes or flows, and does not check conformance to an approved brief. Audit and polish are sibling commands: `reference/audit.md`, `reference/polish.md`.

| Part | Scores | Verdict |
|---|---|---|
| critique + rubric | 4/5/4/5/4/4/5/4/2 | ADAPT with Apache attribution |
| impeccable-finish-reviewer agent | 4/5/5/5/4/4/5/5/4 | ADAPT the pattern |
| audit | 4/4/4/5/4/4/5/4/4 | ADAPT (five dimensions, WCAG field) |
| document (DESIGN.md) | 4/5/5/5/4/5/5/3/3 | ADAPT |
| new-work + craft-floor | 4/5/3/5/4/5/5/3/3 | ADAPT |
| shape, clarify, harden, polish | 3/4/3/5/4/5/5/3/4 | REFERENCE |
| ios.md / android.md | 3/4/3/5/4/5/5/5/4 | REFERENCE; if copied, add the ehmo MIT notice |
| `detect` CLI, whole skill | 4/4/4/5/4/3/5/4/4 | OPTIONAL-INTEGRATION |
| launcher, hooks, World Builder, live, accounts | not scored | REJECT for bundling |

Low-score reason. Critique token economy 2: ~10K tokens of instructions before two subagents start.

- **Reuse from critique.** Isolation rule, DEGRADED banner, 0-4 heuristic bands with N/A renormalization, 8-item cognitive load check, five personas, All Findings table, "Since last run" status, and the "Questions skipped" line for delegated runs.
- **Reuse from document.** DESIGN.md format, scan mode that extracts tokens from existing code, never silently overwriting. new-work adds "Missing DESIGN.md never erases coherent code identity". Together these are the best match for our existing-system precedence rule.
- **Engine and network.** The launcher finds or downloads a Rust binary from GitHub releases into `~/.impeccable/bin/<version>/`, checks sha256 and fails closed. Hooks: SessionStart, PostToolUse on Edit/Write, Stop. README says the first edit can trigger the download even when model commands are denied. A daily version check goes to impeccable.style unless opted out. Telemetry is opt-in.
- **npm.** `impeccable` (Node >= 18.19) plus optional per-platform `@impeccable/cli-*`.
- **Detector.** `impeccable detect --json <file|dir|url>`: exit 0 clean, 2 findings, 1 could not scan. Findings carry antipattern, name, description, severity, category, file, line, snippet. 63 rule ids. Web only; contrast checks on JSX/TSX need a URL scan.
- **Calling it from our plugin.** Detect an installed skill, or a CLI already on PATH or in `~/.impeccable/bin`. Never install and never use npx. Set `IMPECCABLE_OFFLINE=1`, `IMPECCABLE_NO_UPDATE_CHECK=1`, `IMPECCABLE_NO_TELEMETRY`. Map P0-P3 to our severity. The skill id `impeccable:impeccable` is inferred from the manifests: **not verified** by running it.
- **NOTICE duties.** Apache-2.0: include the license, mark changed files, keep attribution. NOTICE.md:7-11 credits ehmo (MIT) for ios/android; :37 marks `consent-rules.js` as MPL-2.0 (do not copy).
- **Attribution gap.** README.md:262 says Impeccable started from Anthropic's frontend-design skill; NOTICE.md does not mention it. If we adapt new-work or craft-floor, credit Anthropic too.
- **Pin a commit.** critique.md changed on 24 and 25 December and a release came out today.

---

## 4. gstack (garrytan__gstack)

**Skills that are gone.** `/qa`, `/qa-only` and `/design-review` were removed after 1.114.1.0 (docs/cut-skills.md:9-11). By gstack's own tests on Opus 5.6, `/qa` tied the plain model (57 of 60 planted bugs each) at about twice the cost, and `/design-review` lost to a plain request (4 wins, 15 losses, 13 ties). README.md:57: "No skill has shown a clear benefit on Opus 5.6 yet". I found no published comparison for the remaining design skills. **Judgment:** this is a warning for us. Our skills need a with/without test, not only good prose.

**License.** The repo is MIT, but NOTICE.md:9-21 and the source headers mark design content as derived from Impeccable (Apache-2.0): `scripts/resolvers/design.ts:292-314`, `lib/design-catalog.ts:2`, `design-consultation/sections/proposal-and-preview.md`. Other parts come from Elaya, hallmark and ibelick (all MIT). The generated `plan-design-review` and `design-shotgun` files carry no such header. Take Impeccable ideas from Impeccable.

**Machinery versus method.** Rendered SKILL.md files are generated from templates. At load they run a startup script: update check, telemetry log, state in `~/.gstack`, onboarding prompts. Setup needs Bun and adds hooks to `~/.claude/settings.json`. Telemetry is on by default for new installs on a personal computer outside European time zones, with a notice (docs/privacy.md). The image tool uses OpenAI or Gemini keys and costs money. Outside voices send plan content to OpenAI when opted in.

| Skill | Template -> rendered words (tokens) | Scores | Verdict |
|---|---|---|---|
| design-consultation | 1740 -> 5002 + 5966 section (~20,084 full run) | 4/4/4/5/2/2/3/1/1 | REFERENCE |
| plan-design-review | 2510 -> 6598 + 6867 section (~24,373 full run) | 3/4/3/5/3/2/3/1/1 | REFERENCE |
| design-shotgun | 1761 -> 4447 (~12,035 full run) | 3/4/3/5/3/2/3/2/1 | REFERENCE |
| design-html | 641 (~1,002) | 3/4/3/5/4/3/3/4/5 | REFERENCE |
| design-taste | 827 -> 1122 (~2,500) | 3/4/3/5/3/3/3/3/4 | REFERENCE |
| design-motion | 1536 -> 2075 (~9,859 full run) | 3/4/3/5/3/3/3/3/2 | REFERENCE |
| runtime, setup, image binary | - | not scored | REJECT |
| qa, qa-only, design-review | removed | - | not available |

Low-score reasons. Licensing 2: Apache content inside an MIT repo. Security 2: startup script, home writes, telemetry, API keys. Autonomy 1-2: one question per issue (AskUserQuestion is on 15 lines of the plan-design-review section file). Tokens 1-2: roughly two thirds of the rendered text of the two largest skills is machinery.

- **design-consultation.** Keep: check for an existing DESIGN.md first, the memorable-thing question, independent proposals before synthesis with the author's own draft withheld, SAFE/RISK split with at least two risks, coherence check.
- **plan-design-review.** Keep: seven passes, state coverage table, "what would make it a 10", overall = lowest pass, "if deferred, what happens" table. It amends a *plan*; it is not a critique of screens.
- **design-shotgun.** Keep: variant distinctness test (swap the headlines) and concepts before pixels. Its doctrine paraphrases Krug's *Don't Make Me Think*, so reference only.
- **design-motion.** Keep the rules: gate motion by frequency, durations, shorter exits, reduced motion.

---

## 5. UI/UX Pro Max (nextlevelbuilder__ui-ux-pro-max-skill)

**What it is.** `.claude/skills/ui-ux-pro-max/SKILL.md` (2570 words, ~4,740 tokens) plus two references (~9,900 tokens). Python scripts search local CSVs and assemble a "design system". Six sibling skills: banner-design, brand, design, design-system, slides, ui-styling.

**Record counts (parsed with my script).** colors 194, products 194, ui-reasoning 194, styles 89 (51 active, 29 supplemental, 9 deprecated), typography 74, ux-guidelines 141, charts 25, landing 34, icons 105, motion 20, google-fonts 1934, app-interface 32, react-performance 44, stacks 1355 rows in 23 files. These match `data/catalog-summary.json` where it lists the same item.

**Python.** Python 3 standard library only in `src/ui-ux-pro-max/scripts`; my import grep found no network module there. Writes only with `--persist`, `--preview` or `--output-dir`. The sibling `design` skill is different: its logo/icon/CIP scripts call Gemini and other paid image services with API keys.

**Provenance.** `data-provenance.json` has 58 records; 33 cover ui-reasoning rows, and 31 of those cite only the project's own products.csv and colors.csv. The colors record says it "Does not attest that every palette pair was measured" (:1238). typography.csv has provenance for 9 of 74 rows, and for import details, not for taste. ux-guidelines provenance is better, citing W3C, GOV.UK, NN/g and Baymard for the rows it covers. **Judgment:** the style, palette and product-reasoning data is mostly unsourced opinion.

**Fonts and brands.** google-font-licenses.json lists 1894 OFL, 35 Apache-2.0 and 5 UFL families. That is metadata, not font files. The `ui-styling` skill does bundle font files: its `canvas-fonts` listing is identical to Anthropic's canvas-design skill, and I saw no credit in ui-styling/SKILL.md or README.md. No OFL text matches the IBMPlexSerif and InstrumentSerif file names (sibling-family texts are present). Its LICENSE.txt is Apache-2.0 with the copyright line left as a template (:190). Style rows also describe vendor systems (Fluent 2, Polaris, Spectrum, Apple). Copy none of this.

### Contrast check (all 194 palettes, WCAG 2.x formula)
Script: `scratchpad/work-03/audit_uipro.py`. It self-checks black/white = 21:1 and #767676 on white between 4.5 and 4.6.

| Pair | Threshold | Fail |
|---|---|---|
| On-primary, on-secondary, on-accent, on-destructive | 4.5 | 0 of 194 each |
| Foreground/background, card text/card, muted text/muted | 4.5 | 0 of 194 each |
| Muted text on background, and on card | 4.5 | 1 of 194 each (Spatial Computing OS / App, 1.63 and 2.03) |
| Primary used as text or link on background | 4.5 | 94 of 194 (48%) |
| Accent used as text on background | 4.5 | 113 of 194 (58%) |
| Primary against background (non-text) | 3 | 30 of 194 (15%); worst 1.11 |
| Accent against background (non-text) | 3 | 12 of 194 (6%); worst 1.97 |
| Border on background, and on card | 3 | 175 of 175 hex borders each; 19 rows use non-hex values and were skipped |
| Focus ring on background | 3 | 0 of 194 |

Reading: declared text pairs are sound. The risk is undeclared use: primary or accent as link text, and `Border` as the only edge of an input. Decorative borders need no 3:1, so the border result is a usage warning, not 175 WCAG failures.

### Does the data help or hurt our rules?
**Judgment: it hurts visual-design and design-system; the UX guideline rows help a little.**
- Palettes converge on common defaults. My hand-written list of default Tailwind swatches matches 169 of 194 primaries and 189 of 194 accents. Most common primaries: #2563EB (17) and #7C3AED (16). 69 primaries are blue.
- Product type decides style, which is the reflex our spec forbids. SaaS -> Glassmorphism + Flat with a blue primary. "AI/Chatbot Platform" -> "AI purple + cyan", while 14 reasoning rows list purple as an anti-pattern.
- 95 of 194 products are offered a glass, aurora, neumorphic or soft-UI style as primary or secondary.
- It contradicts itself. Healthcare App gets Neumorphism with a "wcag-aaa-compliance" must-have (ui-reasoning.csv:9), but the Neumorphism row says accessibility risk is high and not to use it for critical accessibility (styles.csv:3). SaaS "if_data_heavy" -> glassmorphism (ui-reasoning.csv:2), a style marked conditional on accessibility.
- 14 products carry an urgency rule in Decision_Rules (for example "add-urgency-colors" for E-commerce), a dark-pattern risk.
- Fonts: by my prefix list of overused families, 30 of 74 heading fonts and 32 of 74 body fonts match; Inter leads both.
- 194 reasoning rows share 34 distinct Reasoning values (including blanks); 161 have no confidence value.
- **Existing design systems do not take precedence.** The tool protects its own `design-system/<slug>/MASTER.md` from overwrite, but I found no step in SKILL.md, nor a match in design_system.py, that reads a project's own DESIGN.md, tokens or Tailwind config. "REQUIRED for new pages/projects" in Step 2 could put a second source of truth next to an approved system.

| Part | Scores | Verdict |
|---|---|---|
| ux-guidelines.csv, quick-reference.md | 3/3/3/5/4/5/4/5/3 | REFERENCE (checklist source; re-verify each rule) |
| styles, colors, products, ui-reasoning, typography, landing | 3/2/3/5/3/5/4/4/3 | REJECT as a design source |
| `--design-system` generator | 3/2/4/5/4/4/4/5/3 | REJECT by default. Optional only if a user asks, never when a design system exists |
| charts.csv | 3/3/3/5/4/5/4/5/4 | REFERENCE |
| design, brand, banner-design, slides, ui-styling, design-system siblings | not scored | REJECT: off target, API keys, bundled fonts |

Method 2: product-type lookup with internal contradictions. Some guideline rows are also weak: row 1 rates smooth scrolling High severity, and row 25 still suggests fastclick for tap delay.

---

## 6. Conclusion per target skill

| Target | Best source here | Runner-up | No source covers; we write |
|---|---|---|---|
| ux-brief | Intent `strategize` | Impeccable `shape` | Platforms, success criteria with metrics, risk register, requirement IDs, import from product discovery without repeating it |
| ux-blueprint | **None adequate** | Intent `specify` table + `blueprint` dependencies | Screen inventory, roles x screens, navigation model, feature dependencies, priorities, requirement -> story -> flow -> screen trace, schema |
| information-architecture | Intent `organize` | gstack plan-design-review IA pass | Role-based navigation, native/desktop patterns, IDs, machine-readable tree |
| user-flow-design | Intent `journey` | gstack journey pass (thin) | Mermaid output, JSON flow schema, check that both match, link to screen IDs |
| interaction-design | Intent `fortify` + `include` | Impeccable `harden`; gstack motion rules | Permission-denied and destructive states, focus management, state x screen matrix with a completeness check |
| wireframe-design | Intent `wireframe` | None close | Light kit, screen IDs on frames, autonomous default format, gate that blocks styling |
| ux-writing | Intent `articulate` + `localize` | Impeccable `clarify` | String inventory keyed to screen and state, length and expansion limits, term list |
| design-system | Impeccable `document` | gstack `design-consultation` | Precedence gate (approved system -> code tokens -> new), token schema, contrast check on *used* pairs, drift report |
| visual-design | Impeccable `new-work` + `craft-floor` | gstack SAFE/RISK and variant distinctness | Alternatives tied to the brief, recorded choice, checks against the approved system |
| prototype-design | Intent `wireframe` prototype view | gstack `design-shotgun` / `design-html` | Provider abstraction, Claude Design bridge, fallback, prototype-to-flow coverage |
| ux-critique | Impeccable `critique` + rubric | Intent `evaluate` | Finding schema with evidence and confidence, critique of wireframes and flows, brief conformance, synthesis outside the designer's context |
| usability-testing | Intent `investigate` + `evaluate` | Impeccable personas | "Simulated" label enforced by schema, ban on invented participants, separate real and simulated result files |
| ux-verification | Impeccable `finish-reviewer` + `audit` | `impeccable detect` if installed; gstack `design-html` verify step | Conformance to approved artifacts, visual regression, state coverage run, native/desktop paths, evidence manifest |

## 7. Corrections to our spec
1. Intent `blueprint` is a service blueprint, not an application blueprint. ux-blueprint has no upstream base.
2. usability-testing should cite Intent `investigate` first; `evaluate` is expert review.
3. "Impeccable Critique" is a command inside one skill, for built web UI. It cannot review wireframes or flows as is.
4. gstack Plan Design Review edits plans in the author's context; it is not an independent critique. gstack QA and design-review no longer exist.
5. UI/UX Pro Max conflicts with two of our own rules (no generic AI look, existing system first). Remove it as a design-system source.
6. Intent's "no narrator" rule conflicts with our IDs, evidence labels and flagged assumptions.
7. Independence must cover synthesis, not only the assessors.

## 8. Licensing and security
- Intent: CC0, safest to copy. Impeccable: Apache-2.0 duties; credit ehmo if its files are used, and Anthropic as a courtesy. gstack: MIT label is incomplete for design files. UI/UX Pro Max: MIT for data, but thin provenance and bundled fonts with incomplete notices.
- Do not bundle or auto-run: Impeccable launcher and hooks, gstack setup and startup script, UI/UX Pro Max image scripts.

## 9. Not verified
- No upstream skill, script, detector or hook was executed, so output quality and invocation ids are unproven.
- Impeccable's behavior with the offline variables set; read in docs and launcher only.
- Legal sufficiency of any attribution; this is a reading of files, not legal advice.
- Whether ui-styling's fonts are byte-identical to Anthropic's (file names match only) and who first published the set.
- UI/UX Pro Max: I read samples of rows plus whole-file statistics, not every row. Stack CSVs were counted, not reviewed. The Tailwind and overused-font lists are my own.
- gstack: whether remaining design skills beat a plain prompt; no published result found.
- Intent philosopher, storytelling and present were not reviewed in depth.
