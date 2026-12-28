# 02 - Design skill packs (Anthropic, cuellarfr, richhemsley3)

Scope: UX half of `ux-superpowers`. Reading date 2026-12-28. Upstream root `U` = `<scratch>/upstream`.
Owl-Listener/designer-skills moved to another worker (**see 08**); section 5 keeps only short findings made before that change.
Paths are relative to `U`. Files were read directly; no upstream script was run; nothing was installed.
Labels: **File says** = in the source. **Judgment** = mine. WCAG statements are from my own knowledge of WCAG 2.2, not re-fetched from w3.org.

Score order (1-5): **Cov** coverage of our target / **Meth** method quality / **Out** output completeness / **Mnt** maintenance / **Lic** licence clarity / **Sec** security / **CC** Claude Code compatibility / **Aut** fitness for autonomous runs / **Tok** token economy. Scores are judgment. A reason follows for any score <= 2. Tokens are chars/4 estimates.

## 0. Sources, commits, licences

| Pack | Commit read | Licence that governs | Stars / last push (gh api) |
|---|---|---|---|
| anthropics/knowledge-work-plugins (`design/`), "KWP" | cda82fc853026cda5cfac488ea6d931cf5c89859 | Apache-2.0, root LICENSE (none inside `design/`) | 38733 / 2026-12-18 |
| anthropics/skills | 719bc4d770751e89b8937629f83a2f87bcdef070 | No root LICENSE (GitHub detects none); per-skill `LICENSE.txt` | 213004 / 2026-12-22 |
| cuellarfr/design-skills | 7e25e66e87f64f9d3dea22198f9e29937e7c48f5 | MIT, "Copyright (c) 2026 Carlos C." | 183 / 2026-09-30 |
| richhemsley3/claude-design-skills, "R" | 1185d0d84974eaed6e927b953243c96754de02b6 | MIT, "Copyright (c) 2026 Rich Hemsley" | 5 / 2026-04-27 (one-day repo) |

### anthropics/skills licences, exactly
| Skill | LICENSE.txt | Note |
|---|---|---|
| webapp-testing, web-artifacts-builder, theme-factory, canvas-design, brand-guidelines, skill-creator | Apache-2.0, "Copyright 2026 Anthropic, PBC." | six identical files (md5) |
| frontend-design | Apache-2.0 text, appendix removed, **no copyright line** | keep the text and attribute Anthropic ourselves |
| docx / pdf / pptx / xlsx | Apache-2.0 with unfilled copyright placeholder | README also calls them open source, so "source-available only" is not true at this commit |
| doc-coauthoring | **no licence file** | do not copy |

Extra: `canvas-design` bundles fonts under SIL OFL (separate `*-OFL.txt`). `web-artifacts-builder` bundles `shadcn-components.tar.gz` (19,967 bytes): contents and licence **not inspected**. `skill-creator/SKILL.md` has no `license:` frontmatter although LICENSE.txt exists.

### Names: spec versus reality
| Spec wording | Real skill | Evidence |
|---|---|---|
| "Anthropic UX Writing" | **`ux-copy`** | `knowledge-work-plugins/design/skills/ux-copy/`. `design/README.md:35` still lists the stale name `ux-writing` |
| "Anthropic Design System Management" | **`design-system`** | `design/skills/design-system/`. `design/README.md:34` still lists `design-system-management` |
| "Anthropic Accessibility Review" | `accessibility-review` | correct name, but it is **WCAG 2.1**, not 2.2 |
| "Anthropic User Research" | `user-research` | very thin (~450 tok); `research-synthesis` is the more useful sibling |
| "Anthropic Design Critique", `design-handoff` | same | correct |
| "Anthropic Frontend Design" | `frontend-design` in anthropics/skills | correct |

The plugin has no `commands/` directory; `/critique`, `/handoff`, `/accessibility` (`design/README.md:18-22,45,69,77`) are stale names.

---

## 1. anthropics/knowledge-work-plugins `design/` (plugin v1.2.0)

Common facts:
- Seven single-file skills. No references, scripts or tests. ~6,700 tok in total. Licence for all: Apache-2.0 (repo root).
- `design/.mcp.json` declares slack, figma, linear, asana, atlassian, notion, intercom, plus calendar and gmail entries with empty URLs. **Installing the plugin adds those MCP servers.** Copy text, do not depend on the plugin.
- `~~category` placeholders and `../../CONNECTORS.md` links break if a file is copied as is.
- **Argument bug**: `accessibility-review/SKILL.md:19`, `design-critique/SKILL.md:19`, `design-handoff/SKILL.md:19` use `@$1`. In current Claude Code skills `$0` is the first argument and `$1` the second (Claude Code docs, skills page), so a single argument is not substituted. Our skills should use `$ARGUMENTS` or `$0`.
- Neither invites nor forbids fabricated research.

### 1.1 `design/skills/accessibility-review` (637 w, ~1,100 tok)
- **Does**: compact audit prompt with a criteria list and a report template (findings per principle, contrast table, keyboard table, screen-reader table).
- **Reuse**: the report tables; "automated scan (catches ~30%)" plus test with real assistive technology (`:56`).
- **Gaps / errors**: targets WCAG **2.1** AA (`:3,:11,:21,:66`). Nothing from 2.2. Lists **2.5.5 44x44 under "WCAG 2.1 AA"** (`:33`); it is AAA. About 14 criteria; missing among others 1.4.10, 1.4.12, 1.4.13, 2.1.2, 2.4.1, 4.1.3. Zoom to 200% only (`:60`), so no 320 CSS px reflow check. No "not tested" status.
- Scores 2/2/4/4/5/5/3/3/5 (Cov, Meth: wrong WCAG version, a mislevelled criterion, few criteria).
- **Verdict: REFERENCE** (report tables only).

### 1.2 `design/skills/design-critique` (595 w, ~1,010 tok)
- **Does**: five-lens critique matched to design stage; severity table; what works; priorities.
- **Reuse**: stage matching; short output template.
- **Gaps**: no evidence field, screen IDs, severity definitions, heuristic IDs or reviewer independence. Asks for a design if none given.
- Scores 3/3/3/4/5/5/3/3/5. **Verdict: REFERENCE** (template shape).

### 1.3 `design/skills/design-handoff` (584 w, ~1,020 tok)
- **Does**: handoff spec template: visual, interaction, content, edge cases, accessibility; tables for tokens, components, states, responsive, motion.
- **Reuse**: nearly all of the skeleton; "Don't assume", "Use tokens, not values", "Describe the why".
- **Gaps**: no requirement mapping, acceptance criteria, IDs, approvals or machine-readable form; focus missing from its state list.
- Scores 4/4/4/4/5/5/3/4/5. **Verdict: ADAPT** (base for `design-handoff`).

### 1.4 `design/skills/design-system` (826 w, ~1,450 tok) - the spec's "Design System Management"
- **Does**: three modes: audit, document, extend.
- **Reuse**: token coverage (defined versus hard-coded), component completeness table, and in extend mode the "why existing patterns are not enough" section.
- **Gaps**: no DTCG, tiers, theming or governance; focus missing from states; X/100 score has no formula.
- Scores 3/3/4/4/5/5/4/3/5. **Verdict: ADAPT** (audit and extend modes).

### 1.5 `design/skills/user-research` (265 w, ~450 tok)
- **Does**: methods table with sample sizes and an interview outline.
- **Gaps**: almost everything our `ux-research` needs; no evidence classes, no anti-fabrication rule.
- Scores 1/2/1/4/5/5/4/2/5 (Cov, Meth, Out: an outline with no artifact; Aut: assumes a human runs the study). **Verdict: REFERENCE.**

### 1.6 `design/skills/research-synthesis` (432 w, ~780 tok)
- **Does**: turns supplied research into themes, insight-to-opportunity table, segments, recommendations, questions, methodology notes.
- **Reuse**: "X of Y participants" prevalence, participant IDs on quotes, "Separate observations from interpretations".
- **Gaps**: no stop when input is empty; no assumption or simulated class; suggests publishing to connected tools.
- Scores 3/4/4/4/5/4/4/3/5. **Verdict: ADAPT** (findings template).

### 1.7 `design/skills/ux-copy` (552 w, ~890 tok) - the spec's "UX Writing"
- **Does**: CTA, error (what + why + fix), empty-state and confirmation patterns; alternatives table with rationale.
- **Gaps**: localisation is a single output field; nothing on RTL, plurals, variables or expansion; no string IDs.
- Scores 2/3/3/4/5/5/4/4/5 (Cov: no localisation, no accessible-name guidance). **Verdict: REFERENCE.**

---

## 2. anthropics/skills (7 skills)

### 2.1 `skills/frontend-design` (1,516 w, ~2,365 tok; updated 2026-09-03)
- **Does**: art direction for web UI. Token plan (4-6 colours, type roles, ASCII layout, principles), self-critique against the brief, build, screenshot critique.
- **Reuse**: the concrete list of AI-default looks (cream + serif + terracotta; near-black + acid accent; hairline broadsheet; SaaS card kit; template chrome such as all-caps eyebrows and mono labels); plan-critique-build-look loop; "spend your boldness in one place"; UI writing notes (an action keeps its name through the flow).
- **Gaps**: one direction, not alternatives; landing-page bias; accessibility gets one line; weak on dense enterprise UI and existing design systems.
- Apache-2.0. No scripts. Already installed on this machine as a plugin. Scores 4/5/2/5/4/5/5/4/4 (Out: no written artifact or choice record). **Verdict: ADAPT** for `visual-design`.

### 2.2 `skills/webapp-testing` (501 w, ~1,000 tok)
- **Does**: Python Playwright "look first, then act" plus `scripts/with_server.py`.
- **Reuse**: recon-then-action order; server lifecycle idea.
- **Security / robustness** (read, not run): `shell=True`; stdout/stderr piped and never drained, so a chatty server can block; `terminate()` hits the shell and can leave the child server alive, notably on Windows; port check accepts any process already on the port; relies on `networkidle`, which Playwright docs discourage (my knowledge); `/tmp` paths.
- Scores 2/3/1/4/5/3/3/3/5 (Cov: belongs to `ux-verification`, not design; Out: no report format). **Verdict: REFERENCE**; write our own helper.

### 2.3 `skills/web-artifacts-builder` (446 w, ~790 tok)
- **Does**: scaffolds React/Tailwind/shadcn for a claude.ai artifact and bundles to one HTML file.
- **Security**: `npm install -g pnpm`, unpinned `pnpm create vite`, `rm -rf dist bundle.html`, opaque tarball.
- Scores 1/2/1/3/3/1/2/2/5 (wrong purpose; no design output; unpinned global installs; claude.ai-oriented; needs network). **Verdict: REJECT.**

### 2.4 `skills/theme-factory` (486 w, ~795 tok + ~1,380)
- **Does**: ten preset palette/font pairs, mainly for slides; stops for the user to choose.
- Scores 1/1/1/3/5/5/4/1/5 (fixed palettes are the opposite of design from a brief; no artifact; blocks on a question). **Verdict: REJECT.**

### 2.5 `skills/canvas-design` (1,749 w, ~3,020 tok)
- **Does**: poster/PDF art ("90% visual, 10% text"). Its prompt also asserts an earlier user statement that was never made.
- Scores 1/2/1/3/4/4/4/3/3 (art, not UI; prompt trick we must not copy; no UX artifact). **Verdict: REJECT.**

### 2.6 `skills/brand-guidelines` (329 w, ~580 tok)
- **Does**: applies Anthropic's own colours and fonts.
- Scores 1/1/1/3/3/5/5/3/5 (would put Anthropic's brand on users' products; Apache-2.0 s.6 grants no trademark rights). **Verdict: REJECT.**

### 2.7 `skills/skill-creator` (5,205 w, ~8,410 tok + ~9,980)
- **Does**: builds and evaluates skills: with-skill versus baseline runs, graded assertions (`text`, `passed`, `evidence`), blind comparison, trigger-description tuning (20 queries, 60/40 split, 3 runs).
- **Reuse for our repo's dev process**: eval format, baseline comparison, trigger tests.
- **Dependencies**: Python; scripts start `claude -p` subprocesses and open a browser. Overlaps `superpowers:writing-skills`.
- Scores 1/4/4/5/5/3/5/3/2 (Cov: not a UX skill; Tok: heavy). **Verdict: OPTIONAL-INTEGRATION** (development only; do not ship).

---

## 3. cuellarfr/design-skills (all 10)

Plugin v1.0.0, packaged 2026-08-23; company references removed 2026-09-30, with some left. Pure Markdown; no scripts, tests or runtime network use. `ux-writing/docs/figma-integration.md:50,104` documents Figma MCP setup only. Rooted in named books (Cooper, Saffer, Krug, Torres, Kalbach, Garrett...): facts and methods are reusable, wording should be ours. **Best independent pack of the three**, but too long: SKILL.md files 2,750-8,460 tok, supporting files 16,600-59,200 tok each. MIT for all; exceptions noted.

### 3.1 `skills/accessibility-audit` (2,222 w, ~3,430 tok; supporting ~17,950)
- **Does**: five-layer audit with severity, triage, report template, checklist by task, and a rules file for coding agents.
- **Reuse**: layer order; checklist by task; report template with reproduce steps and before/after code; keyboard script; `templates/accessibility-rules-file.md` as prevention input for our implementation rules.
- **WCAG**: all nine 2.2 additions present and correctly levelled; 2.5.8 = 24 px AA and 2.5.5 = 44 px AAA correct (`references/wcag-checklist.md:160-161`); 4.1.1 correctly absent. Errors in section 6.
- **Gaps**: no pass/fail/not-tested/manual-needed status per criterion; the template offers "Overall conformance: Passes", which a scan-only agent must not claim; web only.
- Scores 4/4/4/4/5/5/5/3/3. **Verdict: ADAPT** (base for `accessibility-review`).

### 3.2 `skills/design-critique` (5,208 w, ~8,460 tok; supporting ~23,890)
- **Does**: nine-step critique; Nielsen heuristics; critique by fidelity; Krug test; IA evaluation; content evaluation; multi-evaluator scorecard.
- **Reuse**: feedback formula what + principle + why + recommendation; fidelity table; IA quick diagnostic; evaluator-aggregation table.
- **Flaws**: two severity scales. In SKILL.md 1 = cosmetic (`SKILL.md:89-94`) and 0 = not a problem; templates say 0 = Cosmetic, 1 = Minor (`templates/design-critique-template.md:31`, `templates/heuristic-evaluation-template.md:115`). "Under 3 clicks" and 5-7 item limits are folklore.
- **Gaps**: evidence and screen IDs per finding; independence from the designer; design-system conformance.
- Scores 4/4/4/4/5/5/5/3/2 (Tok: 8k before references). **Verdict: ADAPT**, cut to about a quarter.

### 3.3 `skills/interaction-design` (3,274 w, ~5,550 tok; supporting ~18,640)
- **Does**: component states, state machines, response-time thresholds, gestures with alternatives, error prevention, undo, motion.
- **Reuse**: 12-state table; state/event/transition/action/guard model with a worked table and "impossible states" check (`references/state-and-transitions.md`); parallel states (`:66-70`); empty-state types including permission; recovery flows for network, server, session expiry and edit conflict (`references/error-prevention.md`); `templates/state-inventory-template.md`.
- **Flaws**: "Remove team member?" -> "Remove immediately" with undo (`references/error-prevention.md:77`) is unsafe unless the operation is truly reversible; timed undo raises WCAG 2.2.1 questions; disabled = 40% opacity with no pointer events hides the reason; "saved locally" copy assumes offline storage exists.
- **Gaps**: partial-data state; machine-readable output.
- Scores 5/4/4/4/5/5/5/4/3. **Verdict: ADAPT** (base for `interaction-design`).

### 3.4 `skills/design-systems` (1,944 w, ~3,400 tok; supporting ~21,460)
- **Does**: three-tier tokens, naming tests, component spec, interface inventory, governance, lifecycle, maturity.
- **Reuse**: component spec template (including when NOT to use, ARIA, tokens, focus state); interface inventory; semantic naming tests.
- **Flaws**: main token examples use bare `value` (`references/design-tokens.md:30-44`) while its DTCG section uses `$value`. String colours/dimensions look like an older DTCG draft; the current spec was **not verified online**.
- **Gaps**: detection and precedence of an existing system; contrast checks per theme; grid, breakpoints, icons.
- Scores 4/4/4/4/5/5/5/3/3. **Verdict: ADAPT.** (UI/UX Pro Max and gstack are covered by other workers.)

### 3.5 `skills/ux-research` (1,920 w, ~3,490 tok; supporting ~34,540)
- **Does**: methods catalogue (card sort, tree test, interviews, usability tests), SUS/SEQ/UMUX-Lite/NASA-TLX, continuous discovery, templates.
- **Reuse**: research plan, screener, interview guide, test plan, findings report with participant IDs; persona checklist "Every claim traces to a specific research source" (`templates/persona-template.md:131`).
- **Flaws**: recording name `Study-ParticipantName-YYYY-MM-DD` (`SKILL.md:124`) leaks personal data, against its own anonymisation field (`templates/research-plan-template.md:106`); "High = 30%+" (`SKILL.md:206`) means one person in a three-person test; "5 users catch ~85%" stated without its assumptions (`SKILL.md:91`); payroll residue in persona template (`:64,:81-83`); UMUX-Lite formula is a plain rescale, not SUS-equivalent.
- **Gaps**: no rule for having no data; no simulated class; assumes human facilitators.
- Scores 4/4/4/4/5/4/5/2/2 (Aut: people required, no no-data path; Tok: ~38k in full). **Verdict: ADAPT** (base for `ux-research` and `usability-testing`).

### 3.6 `skills/journey-mapping` (3,863 w, ~6,510 tok; supporting ~26,430)
- **Does**: journey, experience, service-blueprint, ecosystem maps; flow diagramming after Garrett's visual vocabulary.
- **Reuse**: user decision versus system condition, page stacks, and the inventory-connect-group-validate process (`references/flow-diagramming-visual-vocabulary.md`); "Assumption-Based Journey Map (clearly labeled as such)" (`examples/diagram-selection-scenarios.md:166-180`).
- **Gaps**: no Mermaid, no machine-readable output.
- Scores 3/4/3/4/5/5/5/3/2 (Tok). **Verdict: REFERENCE.**

### 3.7 `skills/ux-strategy` (3,458 w, ~5,980 tok; supporting ~24,610)
- **Does**: JTBD, opportunity trees, HEART, value proposition, experiments.
- **Reuse**: proto-personas "are assumptions, not research. Label them as such" (`references/value-proposition.md:141`).
- Overlaps Product Superpowers. Scores 2/4/3/4/5/5/5/3/2 (Cov: product strategy; Tok). **Verdict: REFERENCE.**

### 3.8 `skills/design-ops` (2,900 w, ~4,670 tok; supporting ~25,040)
- **Does**: handoff, design QA, team rituals, maturity.
- **Reuse**: `templates/handoff-checklist-template.md` (state coverage matrix, API dependency table, pluralisation, sign-off); design acceptance criteria at named widths; QA issue format (what, expected, actual, severity, environment).
- **Flaws**: 44 px given as the requirement without saying it exceeds AA; axe "~57%" (`references/design-qa.md:249`) disagrees with this pack's other figures. Rituals are irrelevant to agents.
- Scores 4/4/4/4/5/5/5/3/3. **Verdict: ADAPT** (handoff and QA parts).

### 3.9 `skills/design-elevation` (1,446 w, ~2,750 tok; supporting ~59,170)
- **Does**: rewrites UI toward a Tailwind-based house look; bundles Polaris, Carbon, Spectrum and Lightning token tables.
- **Problems**: imposes a generic look (Inter, gray-50, rounded-lg, blue); "automatically transforms" existing UI against our rule that an existing system wins. Shopify Polaris's licence limits use to Shopify-related apps (licence fetched and read; the exact terms need a proper check if anyone wants these tables); Lightning is `NOASSERTION` on GitHub; Carbon and Spectrum tokens are Apache-2.0 but no notices are carried.
- Scores 2/2/2/4/2/4/5/3/1 (generic result; overrides existing systems; no spec artifact; third-party licence risk; 59k tok). **Verdict: REJECT.**

### 3.10 `skills/ux-writing` (2,879 w, ~5,130 tok; supporting ~16,600)
- **Does**: quality standards, error types, tone by emotional state, benchmarks, accessible writing, writing for translation.
- **Provenance**: derived from **content-designer/ux-writing-skill** (MIT, "Copyright (c) 2026 Christopher Greer"; 297 stars; pushed 2026-12-26). The README credits it, but this pack's LICENSE names only Carlos C., so the original MIT notice is missing.
- **Flaws**: house style left in ("Run Payroll", title-case page titles: `SKILL.md:70,182,189-190`); benchmarks such as "8 words = 100% comprehension" are weakly sourced. No RTL, bidi, plural/gender or pseudo-localisation.
- Scores 3/3/3/4/2/5/5/4/3 (Lic: missing upstream notice). **Verdict: REFERENCE; ADAPT the original instead**, with its notice. The original is leaner (SKILL.md 1,048 w, ~1,900 tok, plus references). It is not in our spec's source list. I read its SKILL.md, accessibility guidelines and changelog only.

---

## 4. richhemsley3/claude-design-skills (all 18)

**Frank assessment**: a company's internal skill set, published in one day after search-and-replace. 293 lines in 20 files contain `--sds-*` tokens or the literal phrase "your design system" where a product name seems to have been. Fixed colours, a 220 px sidebar, a 56 px header and data-tokenisation examples remain. The value is a few output shapes. Do not depend on it.

Mnt is 1 throughout: no commits after day one. Licence is the root MIT for every file. Apart from the three D3 skills there are no runtime network calls.

| Skill (`skills/...`) | Size w / tok | What it does; reusable; problem | Cov/Meth/Out/Mnt/Lic/Sec/CC/Aut/Tok | Verdict |
|---|---|---|---|---|
| accessibility-auditor | 888 / 1,640 + 1,640 | WCAG **2.1**; keeps **4.1.1** as live (`references/wcag-checklist.md:82`); large text wrongly 18 px / 14 px bold (`SKILL.md:38`, checklist `:21`); misreads 3.3.4 (`:75`); "pre-verified" contrast for tokens the user lacks; auto-fix passes | 2/1/3/1/4/4/4/2/4 (old standard; wrong rules; fixes on false assurance) | REJECT |
| information-architect | 821 / 1,430 | Mermaid sitemap, nav tree, grouping rationale, label alternatives considered | 3/3/4/1/4/5/4/3/5 | REFERENCE |
| ux-flow-planner | 677 / 1,215 | Mermaid conventions; Screen Inventory (Screen, Purpose, Entry From, Key Content, Actions, Exits To); edge-case table | 4/4/4/1/4/5/4/4/5 | **ADAPT** shape only |
| wireframe-agent | 698 / 1,410 | ASCII and grey-box HTML conventions, content priority, four page patterns; fixed shell sizes | 3/3/3/1/4/5/4/3/4 | REFERENCE |
| user-researcher | 1,913 / 3,300 | Usable templates; "Base on real research data" (`:220`) but the persona quote is a "Representative quote that captures their perspective" (`:211`) | 3/2/3/1/4/4/4/2/3 (invites composed quotes; needs people) | REFERENCE |
| design-pipeline | 2,132 / 3,540 | Nine stages, guided or automated. Fabrication hazard (section 7); same agent designs, critiques and fixes | 2/1/3/1/4/4/3/1/3 (router; self-review; research with no source) | REJECT |
| content-copy-designer | 996 / 1,630 | Fair patterns; 4 s auto-dismiss toasts; token residue | 2/3/3/1/4/5/4/3/4 (thin, no localisation) | REFERENCE |
| design-critique | 3,539 / 5,830 + 10,130 | Long heuristic critique; overlaps the next row | 3/3/3/1/3/4/4/3/2 (length) | REFERENCE |
| ux-heuristics | 1,265 / 2,175 + 9,200 | Per heuristic: what to check, common violations, severity guidance. Closely derived from NN/g and Laws of UX: use the ideas, not the text. Advises disabling invalid submit buttons, which is poor for accessibility | 4/3/4/1/3/5/4/3/2 (reference length) | REFERENCE |
| design-reviewer | 750 / 1,320 + 910 | Checks SDS tokens nobody else has | 1/2/3/1/4/4/3/2/4 (tied to missing system) | REJECT |
| component-builder | 785 / 1,510 + 1,150 | Same | 1/2/2/1/4/4/3/2/4 (same) | REJECT |
| page-designer | 839 / 1,700 + 1,130 | Same, fixed shell | 1/2/2/1/4/4/3/2/4 (same) | REJECT |
| qa-specialist | 1,078 / 1,680 + 1,330 | QA checklist tied to SDS | 2/2/3/1/4/4/3/2/4 (same) | REJECT |
| product-designer | 829 / 1,390 + 2,030 | Data-governance product knowledge | 1/2/2/1/4/4/3/2/4 (one company's domain) | REJECT |
| interactive-flow-diagram | 3,041 / 6,710 | D3 HTML flow; `cdn.jsdelivr.net/npm/d3@7` without SRI or exact pin (`:76,78`) | 2/2/3/1/4/2/3/3/1 (network code; colour-only meaning; not diffable; long) | REJECT |
| screen-flow-diagram | 4,237 / 8,030 | Same (`:257`) | 2/2/3/1/4/2/3/3/1 (same) | REJECT |
| journey-map | 4,397 / 8,180 | Same (`:303`) | 1/2/3/1/4/2/3/2/1 (same) | REJECT |
| ux-map-maker | 1,292 / 2,090 | Router over the three above | 1/2/1/1/4/4/3/2/3 (nothing of its own) | REJECT |

---

## 5. Owl-Listener/designer-skills: see 08

Reading was finished before the scope change. Short findings only, commit 42241ae6e1f74a536a731923b4ea3ec24a3a6a43, MIT "Copyright (c) 2026 MC Dean". File 08 takes precedence.
- Broad and shallow: mostly 300-1,300 tok checklists with no output template, IDs or evidence rule.
- Worth a close look: `design-systems/localization-design` (best localisation/RTL text I saw in any of these packs), `ux-strategy/information-architecture`, `interaction-design/navigation-patterns`, `search-ux`, `form-design`, and the Observation / Problem / Fix format in `visual-critique/*`.
- `CONTRIBUTING.md` has a linted description format (what it produces, "Use when", boundary against the nearest neighbour, under 400 characters). Useful for our 24 skills.
- Errors: `visual-critique/skills/critique-color/SKILL.md:12` gives large text as 18 px / 14 px bold; `interaction-design/skills/feedback-patterns/SKILL.md:41` dismisses toasts after 3-5 s; 44 px is called a minimum without saying it is above AA.
- Fabrication: `design-research/skills/user-persona` asks for a photo description and a one-line quote "that captures their mindset".
- `.claude-plugin/marketplace.json` also lists sibling repos, so adding the marketplace exposes more than this repo.

---

## 6. WCAG 2.2 AA check

| Claim or omission | Where | Correct position |
|---|---|---|
| Target standard is WCAG 2.1 AA | KWP accessibility-review; R accessibility-auditor | Our spec requires 2.2 AA |
| 2.5.5 (44x44) listed under AA | KWP `accessibility-review/SKILL.md:33` | AAA. The AA rule is 2.5.8: 24x24 or an exception |
| 44 px given as the requirement, no level | cuellarfr design-ops | Fine as house or platform guidance; label it "exceeds AA" |
| 4.1.1 Parsing as a live criterion | R `references/wcag-checklist.md:82` | Removed in 2.2 |
| Large text = 18 px / 14 px bold | R `SKILL.md:38`, `wcag-checklist.md:21` | 18 pt (24 px) or 14 pt bold (about 18.66 px). **This error passes failing contrast** |
| 1.3.4 Orientation missing | cuellarfr accessibility-audit (grep: no hit) | AA |
| "Exactly one h1" in the audit list | cuellarfr `wcag-checklist.md:49` | Good practice, not a requirement |
| Identical link text must share a destination (2.4.4 A) | cuellarfr `wcag-checklist.md:217` | Not a requirement of 2.4.4 |
| iframe title mapped to 1.1.1 | cuellarfr `wcag-checklist.md:37` | 4.1.2 / 2.4.1 |
| Empty buttons mapped to 2.4.4 | cuellarfr `SKILL.md:186`, `common-issues-and-fixes.md:184` | 4.1.2; 2.4.4 is for links |
| Automated cover "~70-85%" | cuellarfr `testing-tools-and-techniques.md:152`, `accessibility-rules-file.md:94`, also `SKILL.md:52` | Unsupported; conflicts with its own 30-40% and 57%. Never use a percentage as a pass measure |
| axe example tags `wcag2a, wcag2aa, wcag22aa` | cuellarfr `testing-tools-and-techniques.md:43` | **Leaves out `wcag21a` and `wcag21aa`**, so axe skips `autocomplete-valid` (1.3.5), `avoid-inline-spacing` (1.4.12) and `label-content-name-mismatch` (2.5.3). Checked against the axe-core rule files at a2d21d2 |
| 2.5.8 exceptions | cuellarfr `common-issues-and-fixes.md:485` | Mostly right: inline, user-agent, essential and spacing are given; only the "equivalent control" exception is missing |
| 3.3.4 = "confirm destructive actions" | R `wcag-checklist.md:75` | Covers legal, financial, user-data and test submissions; reversible, checked or confirmed |

axe facts for our helper (read from source, not run): `target-size` has `"enabled": false` (`dequelabs__axe-core/lib/rules/target-size.json:5`); per `lib/core/utils/rule-should-run.js` it runs only when its tag (`wcag22aa`) or the rule is requested or enabled. `css-orientation-lock` (1.3.4) is tagged `experimental`. Request `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa` explicitly.

Coverage of new criteria:
| | 2.4.11 AA | 2.5.7 AA | 2.5.8 AA | 3.2.6 A | 3.3.7 A | 3.3.8 AA |
|---|---|---|---|---|---|---|
| cuellarfr accessibility-audit | yes | yes | yes | yes | yes | yes, thin (no paste/password-manager detail) |
| KWP accessibility-review | no | no | no | no | no | no |
| R accessibility-auditor | no | no | no | no | no | no |

## 7. Fabricated research check (our spec forbids it)

| Source | Finding |
|---|---|
| **R design-pipeline** | **Worst.** If the user says research is needed, Stage 1 (`SKILL.md:62-73`) runs plan, synthesis, personas and insights with no step that collects data or stops for it; automated mode goes straight on (`:22`). Eval 0 (`evals/evals.json:6-7`) gives only a problem statement and competitor names ("don't stop and ask me anything") and expects a research report and journey map. No instruction says "invent data"; the design leaves the model no other way for user research (judgment). The line "only fill in rows that are relevant" (`:101`) does not fix this |
| R user-researcher | Persona "Representative quote" (`:211`) invites a composed quote |
| KWP user-research, research-synthesis | Silent. Synthesis expects supplied data |
| cuellarfr | Best guards: persona checklist, assumption-based map label, proto-persona label. No rule for AI-simulated output |

None of these packs has a class for simulated findings. We must write it: observed / supplied / assumption / simulated, a source ID on every claim, quotes only when verbatim from a cited file, and a "no research supplied" output that lists assumptions and questions.

## 8. Conclusions per target skill

Ranking is among the Anthropic, cuellarfr and R packs. "Owl-Listener: see 08" marks targets where that pack competes.

| Target | Best source here | Runner-up | No source here covers; we write |
|---|---|---|---|
| ux-research | cuellarfr `ux-research` templates | KWP `research-synthesis`. Owl-Listener: see 08 | Four evidence classes, no-data path, source IDs, participant-data rule, JTBD tied to product stories, JSON evidence log |
| information-architecture | cuellarfr `design-critique` IA part + `ux-research` card sort | R `information-architect` (output shape). **Owl-Listener: see 08** (likely stronger) | Role and permission navigation, large admin apps, desktop menus, search, taxonomy ownership, JSON sitemap, checking without participants |
| interaction-design | cuellarfr `interaction-design` | none close. Owl-Listener: see 08 (forms) | Partial data, permission-denied and offline contracts, reversible versus irreversible rule, focus behaviour per transition, JSON state matrix |
| wireframe-design | R `wireframe-agent` formats (weak) | none. Owl-Listener: see 08 | Most of it: screen IDs, small and large layouts, states per wireframe, flow links, structure approval before visuals |
| ux-writing | content-designer/ux-writing-skill (original; not in our list) | KWP `ux-copy`. Localisation/RTL: nothing usable here, **Owl-Listener: see 08** | String catalogue with IDs, plurals/gender/variables, bidi, short-string expansion, accessible name versus visible label, glossary |
| design-system | cuellarfr `design-systems` | KWP `design-system` (audit, extend). Owl-Listener: see 08 | Finding and respecting an existing system, current DTCG format, contrast per theme, grid/breakpoints/icons, token validation |
| visual-design | anthropics `frontend-design` | none strong. Owl-Listener: see 08 | Several distinct directions with a recorded choice, dense product UI, existing-brand mode, contrast proof |
| ux-critique | cuellarfr `design-critique`, cut hard | KWP `design-critique`; R `ux-heuristics` as checklist. Owl-Listener: see 08 | Evidence and screen ID per finding, one severity scale, independent reviewer, design-system conformance |
| accessibility-review | cuellarfr `accessibility-audit` with section 6 fixes | KWP report tables. Owl-Listener: see 08 | Status per criterion (pass, fail, needs manual test, not tested, n/a), no conformance claim from scans, 1.3.4, 3.3.8 detail, native apps |
| usability-testing | cuellarfr usability-testing guide + plan template | none strong. Owl-Listener: see 08 | Cognitive walkthrough procedure (none seen), SIMULATED label, small-sample reporting ("2 of 5", not %) |
| design-handoff | KWP `design-handoff` | cuellarfr `design-ops` checklist and acceptance criteria. Owl-Listener: see 08 | Requirement-to-criterion mapping, trace IDs, approval record, JSON contract, no framework assumption |
| user-flow-design | R `ux-flow-planner` output shape (rewritten) | cuellarfr Garrett vocabulary (user decision versus system condition). Owl-Listener: see 08 | Flow schema with Mermaid generated from it, recovery path per failure, dead-end and unreachable-screen checks |
| ux-blueprint | **None.** Nearest is the R `ux-flow-planner` screen inventory | none | Screen inventory, role matrix, feature dependencies, priority, story-to-screen trace. Depends on Intent (another worker) |

Cross-cutting (judgment):
1. No pack here has traceability IDs, machine-readable artifacts or an independent reviewer. That is our own work, not an adaptation.
2. Keep SKILL.md near KWP size (~1,000-1,500 tok) and put cuellarfr-level depth in references loaded on demand.
3. Use one shared severity scale and one shared evidence vocabulary across all review skills.
4. Attribution if text is adapted: Anthropic (Apache-2.0: include licence, state changes), and MIT notices for Carlos C., Christopher Greer and Rich Hemsley.

## 9. Not verified
- No skill was run; compatibility and autonomy scores are from reading.
- `shadcn-components.tar.gz` contents and licence.
- Current DTCG format, WCAG text and Playwright guidance online (own knowledge).
- Statistics quoted by the packs (prevalence, automation percentages, 5-user rule, reading benchmarks).
- cuellarfr files not opened: governance, workshop methods and most examples. Its text was not compared with the books it cites for close copying.
- content-designer/ux-writing-skill was only partly read; full review needed before adapting.
- "None" statements rest on the files read plus grep over these packs.
