# 08 - Owl-Listener/designer-skills

- Commit read: `42241ae6e1f74a536a731923b4ea3ec24a3a6a43` (2026-11-30). 3,821 stars, 489 forks, 11 open issues/PRs, created 2026-03-07.
- License: one root `LICENSE`, MIT, "Copyright (c) 2026 MC Dean". It governs every skill. No per-skill license, no NOTICE, no embedded assets.
- Contents: 111 `SKILL.md`, 34 commands, 9 plugin manifests, 8 scripts in `scripts/`, 2 workflows. No hooks, agents, MCP config, `references/`, templates or skill-level scripts. The only extra files in skill folders are two `EVALS.md`.
- Size: 45,844 words in skills, about 74,700 tokens (characters / 4). Descriptions alone are 24,690 characters, about 6,200 tokens, if all 9 plugins are enabled.
- All 111 skills were read in full. Paths below are relative to the clone.

## Bottom line

- 61 of 111 are thin (under 350 words, mostly headings and bullets), 15 are mid-size (350-499), 35 are 500 words or more. Thresholds are mine.
- 17 are worth adapting, most of them only in part. 60 are reference only (39 of those are thin). 34 rejected. No optional integration.
- This is a breadth library. It names what to cover; it rarely says how to check it. No skill defines an output schema, evidence rule, traceability ID or stop gate.
- For no target skill is this repo enough alone. Its strongest contributions are search and navigation (information-architecture), forms (interaction-design), RTL/localization (ux-writing), concept selection (visual-design) and research reasoning (ux-research).

## 1. Triage of all 111

"size": thin < 350 words, mid 350-499, subst. >= 500. "~tok" = characters / 4. ADAPT = copy/modify with attribution. REFERENCE = method only, write our own.

**design-ops**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| design-critique | ux-critique | 308 | 512 | thin | REJECT | team meeting facilitation |
| design-debt-audit | design-system | 703 | 1156 | subst. | REFERENCE | severity x frequency / effort scoring, debt register fields |
| design-impact-reporting | none | 725 | 1196 | subst. | REJECT | reporting to leadership, out of scope |
| design-qa-checklist | design-handoff, ux-verification | 335 | 533 | thin | REFERENCE | category list only, no check method; 44px unattributed |
| design-review-process | gates | 279 | 455 | thin | REFERENCE | 4 gate checklists |
| design-sprint-plan | none | 306 | 471 | thin | REJECT | workshop planning |
| handoff-spec | design-handoff | 278 | 496 | thin | REFERENCE | section headings only |
| team-workflow | none | 314 | 552 | thin | REJECT | team process |
| version-control-strategy | none | 263 | 466 | thin | REJECT | design file process |

**design-research**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| affinity-diagram | ux-research | 297 | 519 | thin | ADAPT | the cross-interview sampling section only |
| behavioural-analytics | ux-research | 660 | 956 | subst. | ADAPT | tracking checks, funnel shape reading, falsifiable hypotheses, has evals |
| card-sort-analysis | information-architecture | 157 | 286 | thin | REFERENCE | similarity matrix step, no method |
| diary-study-plan | ux-research | 170 | 312 | thin | REJECT | generic |
| empathy-map | ux-research | 296 | 487 | thin | REJECT | allows quotes that are not verbatim |
| interview-script | ux-research | 394 | 659 | mid | ADAPT | leading vs non-leading question table and test |
| jobs-to-be-done | ux-research | 240 | 400 | thin | REFERENCE | job statement format, 8 job stages |
| journey-map | user-flow-design | 293 | 517 | thin | REFERENCE | stage fields; rates emotion with no evidence rule |
| qual-quant-triangulation | ux-research | 627 | 910 | subst. | ADAPT | conflict table, source-to-question mapping, has evals |
| research-repository | ux-research | 864 | 1373 | subst. | REFERENCE | insight record fields (statement, confidence, method, n, source) |
| summarize-interview | ux-research | 191 | 352 | thin | REFERENCE | stated vs inferred label per insight |
| survey-design | ux-research | 863 | 1376 | subst. | ADAPT | question-writing rules, scales, sampling |
| usability-test-plan | usability-testing | 228 | 409 | thin | REFERENCE | plan outline |
| user-persona | ux-research | 356 | 600 | mid | REJECT | invites invented quote, photo, day-in-life |

**design-systems**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| accessibility-audit | accessibility-review | 185 | 344 | thin | REJECT | 185 words, names WCAG 2.2 but lists no criterion |
| component-spec | design-system | 182 | 331 | thin | REFERENCE | 8-part outline |
| design-system-governance | design-system | 757 | 1265 | subst. | REFERENCE | entry criteria, deprecation rules |
| design-token | design-system | 212 | 386 | thin | REFERENCE | 3 tiers; no DTCG format |
| documentation-template | design-system | 162 | 292 | thin | REJECT | outline only |
| icon-system | design-system | 161 | 281 | thin | REFERENCE | size steps |
| localization-design | ux-writing, design-system | 770 | 1318 | subst. | ADAPT | best in repo for RTL/expansion; needs 3 corrections |
| motion-system | design-system | 676 | 1121 | subst. | ADAPT | duration/easing token tables, reduced-motion rules |
| naming-convention | design-system | 162 | 308 | thin | REJECT | pattern list |
| pattern-library | design-system | 182 | 327 | thin | REJECT | outline only |
| theming-system | design-system | 203 | 352 | thin | REFERENCE | theme override at semantic layer |

**designer-toolkit**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| case-study | none | 335 | 523 | thin | REJECT | portfolio |
| design-negotiation | none | 845 | 1392 | subst. | REJECT | soft skills |
| design-rationale | visual-design (decision record) | 282 | 464 | thin | REFERENCE | 7-part decision record |
| design-system-adoption | none | 332 | 546 | thin | REJECT | org change |
| design-token-audit | design-system | 307 | 483 | thin | REFERENCE | coverage, consistency, gap questions |
| presentation-deck | none | 321 | 546 | thin | REJECT | slides |
| ux-writing | ux-writing | 329 | 509 | thin | REFERENCE | short rules, no examples |

**interaction-design**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| animation-principles | interaction-design | 276 | 491 | thin | REJECT | superseded by motion-system, values conflict |
| conversational-ux | interaction-design | 1114 | 1773 | subst. | REFERENCE | error reprompt ladder, if voice/chat is in scope |
| doherty-threshold | interaction-design | 593 | 939 | subst. | REJECT | 400 ms claim not confirmed; conflicts with loading-states |
| error-handling-ux | interaction-design | 307 | 487 | thin | REFERENCE | prevent, detect, communicate, recover |
| feedback-patterns | interaction-design | 311 | 527 | thin | REFERENCE | feedback hierarchy; toast timing needs a11y caveat |
| fitts-law | interaction-design | 589 | 877 | subst. | REFERENCE | correct formula; one harmful row |
| form-design | interaction-design | 650 | 991 | subst. | ADAPT | input-type table, validation timing, error association |
| gesture-patterns | interaction-design | 289 | 500 | thin | REFERENCE | non-gesture alternative rule (maps to 2.5.7, uncited) |
| hicks-law | ux-critique | 416 | 664 | mid | REFERENCE | good caveats |
| interfaces-that-feel | ux-writing | 637 | 976 | subst. | REFERENCE | copy voice by state table |
| jakobs-law | visual-design | 615 | 998 | subst. | REFERENCE | when deviation is justified |
| loading-states | interaction-design | 270 | 479 | thin | REFERENCE | duration bands |
| micro-interaction-spec | interaction-design | 246 | 466 | thin | REFERENCE | trigger/rules/feedback/loops |
| millers-law | ux-critique | 436 | 674 | mid | REFERENCE | most accurate law skill, corrects the 7 myth |
| navigation-patterns | information-architecture | 619 | 1035 | subst. | ADAPT | situation-to-pattern table, active-state rules |
| onboarding-design | user-flow-design | 710 | 1116 | subst. | REFERENCE | 4 onboarding patterns, empty state as onboarding |
| peak-end-rule | user-flow-design | 659 | 997 | subst. | REJECT | overclaims, precise promises from a general effect |
| search-ux | information-architecture | 667 | 1078 | subst. | ADAPT | entry, results, filters, zero results, analytics |
| serial-position-effect | none | 641 | 985 | subst. | REJECT | rigid rules the evidence does not support |
| state-machine | interaction-design | 304 | 488 | thin | REFERENCE | 6-step modelling method, no output schema |
| teslers-law | ux-critique | 605 | 987 | subst. | REFERENCE | user absorbs vs product absorbs table |
| zeigarnik-effect | none | 545 | 895 | subst. | REJECT | memory claim not supported by 2025 meta-analysis; re-engagement hooks |

**prototyping-testing**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| a-b-test-design | usability-testing | 286 | 472 | thin | REJECT | product analytics, out of scope |
| accessibility-test-plan | accessibility-review | 277 | 477 | thin | REFERENCE | 4 testing layers, AT matrix |
| click-test-plan | usability-testing | 261 | 425 | thin | REFERENCE | first-click test; 65% benchmark unsourced |
| concept-selection | visual-design | 587 | 856 | subst. | ADAPT | criteria before comparison, rejected-concept record |
| heuristic-evaluation | ux-critique, usability-testing | 293 | 490 | thin | REFERENCE | 0-4 severity scale, evaluators independent |
| parallel-concepts | visual-design, wireframe-design | 631 | 922 | subst. | ADAPT | distinct-by-behaviour test; citation wrong |
| prototype-strategy | prototype-design | 269 | 465 | thin | REFERENCE | fidelity by question |
| test-scenario | usability-testing | 266 | 433 | thin | REFERENCE | task-writing rules |
| user-flow-diagram | user-flow-design | 287 | 448 | thin | REFERENCE | 7-step order; no Mermaid, no schema |
| wireframe-spec | wireframe-design | 244 | 431 | thin | REFERENCE | annotation list |

**ui-design**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| aesthetic-usability | visual-design | 399 | 677 | mid | REJECT | one line of value |
| color-system | design-system | 244 | 420 | thin | REFERENCE | 4 layers, contrast numbers right |
| dark-mode-design | visual-design | 257 | 428 | thin | REFERENCE | surface elevation; eye-strain claim unsourced |
| data-visualization | visual-design | 302 | 512 | thin | REFERENCE | chart picking; harness has a stronger dataviz skill |
| illustration-style | none | 269 | 468 | thin | REJECT | niche |
| law-of-closure | visual-design | 732 | 1155 | subst. | REJECT | 732 words for one idea |
| law-of-common-region | visual-design | 496 | 743 | mid | REFERENCE | weakest container rule, max 2 nested |
| law-of-continuity | visual-design | 682 | 1093 | subst. | REJECT | long, low yield |
| law-of-figure-ground | visual-design | 775 | 1237 | subst. | REJECT | long, low yield |
| law-of-proximity | visual-design | 437 | 664 | mid | REFERENCE | spacing table; description overclaims |
| law-of-similarity | visual-design | 714 | 1161 | subst. | REFERENCE | conflict table |
| layout-grid | design-system | 237 | 403 | thin | REFERENCE | column defaults |
| platform-conventions | visual-design, interaction-design | 1078 | 1648 | subst. | REFERENCE | useful table, several rows stale |
| readable-measure | design-system | 366 | 554 | mid | REFERENCE | measure by context |
| responsive-design | interaction-design | 248 | 433 | thin | REFERENCE | generic; no 320 px reflow |
| spacing-system | design-system | 225 | 353 | thin | REFERENCE | scale plus density modes |
| typography-scale | design-system | 247 | 385 | thin | REFERENCE | scale defaults |
| visual-hierarchy | visual-design | 295 | 466 | thin | REFERENCE | 4 levels, squint test |
| von-restorff-effect | visual-design | 393 | 595 | mid | REJECT | one line of value |

**ux-strategy**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| business-design | none | 704 | 1079 | subst. | REJECT | commercial advocacy, derived from d.MBA |
| competitive-analysis | none | 192 | 366 | thin | REJECT | Product Superpowers owns it |
| content-strategy | ux-writing | 514 | 851 | subst. | REFERENCE | content model, voice vs tone |
| design-brief | ux-brief | 166 | 304 | thin | REFERENCE | 7 headings |
| design-principles | visual-design | 179 | 299 | thin | REFERENCE | counter-example and trade-off per principle |
| experience-map | none | 191 | 350 | thin | REJECT | generic |
| information-architecture | information-architecture, ux-blueprint | 496 | 838 | mid | REFERENCE | deliverable list; 3-click rule must go |
| metrics-definition | usability-testing | 171 | 310 | thin | REFERENCE | HEART, metric record fields |
| north-star-vision | none | 173 | 302 | thin | REJECT | product strategy |
| opportunity-framework | none | 152 | 281 | thin | REJECT | Product Superpowers owns prioritization |
| service-blueprint | ux-blueprint | 613 | 1019 | subst. | REFERENCE | swim lanes, reading for gaps |
| stakeholder-alignment | none | 162 | 316 | thin | REJECT | Product Superpowers owns it |

**visual-critique**

| skill | feeds | words | ~tok | size | verdict | why / what to take |
|---|---|---|---|---|---|---|
| critique-affordance | ux-critique | 489 | 805 | mid | ADAPT | false/missing affordance questions |
| critique-brand-consistency | ux-critique | 433 | 723 | mid | REFERENCE | "do not invent brand rules" when files are missing |
| critique-color | ux-critique | 472 | 790 | mid | ADAPT | must fix large-text definition first |
| critique-composition | ux-critique | 459 | 772 | mid | REFERENCE | taste questions, weakly checkable |
| critique-information-density | ux-critique | 532 | 847 | subst. | ADAPT | cognitive load, priority, disclosure questions |
| critique-typography | ux-critique | 517 | 823 | subst. | ADAPT | scale and token checks; 14px floor conflicts |
| critique-visual-hierarchy | ux-critique | 383 | 607 | mid | ADAPT | entry point, flow, weight, emphasis |

## 2. Full records: best candidates

Shared by all records, so not repeated:
- License MIT (root file), attribution "MC Dean". Licensing 5/5.
- No dependencies, scripts or network calls. Security 5/5 (one exception: `user-persona` tells the agent to use web search on a product URL).
- Frontmatter is only `name` + `description`; no `allowed-tools`, `model` or hooks. Claude Code compatibility 5/5. Ten design-research skills use `$ARGUMENTS`; behaviour when Claude auto-invokes them without arguments was not verified.
- `references/` words: 0 for every skill.
- Maintenance 4/5: active (Sept and Nov 2026 commits), CI lint, essentially one maintainer (62 commits; next is "claude" with 12, then four people with 1 each). Known factual bugs sit open (PR #56).
- Autonomy: none of these stop to ask a human, but outputs are free prose, so autonomy is mostly 3 (runs, not checkable).

Scores listed as: coverage / method / output / autonomy / token economy.

### ux-research

**design-research/skills/qual-quant-triangulation** - 627 words, ~920 tok. ADAPT. Scores 3/5/3/4/4.
- Does: decides what to believe when analytics and interviews conflict, and designs one resolving study.
- Take: the five-row conflict table; "Which Source Answers Which Question"; pre-declaring what result would drop each account; "do not average the two accounts".
- Gaps: no evidence labels, no output format.

**design-research/skills/behavioural-analytics** - 660 words, ~960 tok. ADAPT. Scores 3/5/3/4/4.
- Does: reads funnels and retention someone else instrumented and returns ranked, killable hypotheses.
- Take: the five "Before You Trust the Number" checks; "Reading the Shape"; "a hypothesis is only useful when it forbids something".
- Gaps: assumes data exists. Overlaps product analytics, so keep it to a short reference file.

Both ship an `EVALS.md`: three cases each, with Input, Must contain, Must not, Why this case. This is the only evaluation material in the repo and a good shape for our own skill evals (spec section 14). Nothing runs them: no script or workflow references them.

**design-research/skills/survey-design** - 863 words, ~1,410 tok. ADAPT. Scores 4/4/3/3/3.
- Take: bad/good question rewrites, question-type table with cautions, order of questions, sampling notes.
- Checked by arithmetic or common knowledge: ~385 responses for +/-5% at 95%, NPS bands, SUS average 68 are right. The "5 minutes" and "10-15 questions" limits are unsourced.

**design-research/skills/interview-script** - 394 words, ~670 tok. ADAPT (section only). Scores 3/4/3/3/5.
- Take: "Question Quality Guardrails", the leading/non-leading table and the test applied to each question.
- Gap: weak on consent, recording and data handling (one word, "consent").

**design-research/skills/affinity-diagram** - 297 words, ~530 tok. ADAPT (section only). Scores 3/4/3/4/5.
- Take: "Cross-Interview Sampling Principle": process each transcript fully, tag P1/P2/P3, check every participant appears, flag single-source themes. It targets a real LLM failure.

Reference only: `research-repository` (insight record fields: statement, confidence, method, date, sample, tags, source links), `summarize-interview` ("explicitly stated or inferred" per insight), `jobs-to-be-done`.

### ux-blueprint

No good source. **ux-strategy/skills/service-blueprint** (613 words, ~1,040 tok) REFERENCE, 2/4/3/3/3. Coverage 2 because it maps service delivery, not screens. Take the "Reading the Blueprint" list (gaps between lanes, single points of failure, long waits). **information-architecture** contributes a sitemap/inventory list that flags orphans, redundant paths and dead ends. Nothing here has a screen inventory with roles, dependencies, priorities or requirement traceability.

### information-architecture

**interaction-design/skills/navigation-patterns** - 619 words, ~1,050 tok. ADAPT. Scores 4/4/3/3/4.
- Take: global/local/utility/contextual split, situation-to-pattern table, active-state rules ("more than color alone"), common mistakes.
- Fix: "more than 7 creates choice paralysis" (line 59) contradicts the repo's own `millers-law`. Material's move from drawer to expanded rail is missing.
- Gaps: no skip links, landmarks or keyboard model; enterprise and desktop are thin.

**interaction-design/skills/search-ux** - 667 words, ~1,100 tok. ADAPT. Scores 4/4/3/3/4.
- Take: search-as-navigation, result item anatomy, filters with counts, zero-results design, search analytics.
- Gaps: no combobox/listbox accessibility, no live-region result counts, no debounce/cancel.

**ux-strategy/skills/information-architecture** - 496 words, ~855 tok. REFERENCE. Scores 4/3/3/3/4.
- Take: four deliverables (sitemap, navigation model, taxonomy, content model) and common mistakes.
- Must drop: "under 3 clicks from any entry point" (line 29). NN/g calls the 3-click rule "an arbitrary rule of thumb that is not backed by data".

### user-flow-design

**prototyping-testing/skills/user-flow-diagram** - 287 words, ~455 tok. REFERENCE. Scores 3/3/2/3/4. Output 2: names shapes, gives no Mermaid and no machine-readable form, both required by our spec. Take the 7-step order and "label every arrow with the trigger". `journey-map` supplies stage fields. `onboarding-design` (710 words) supplies four first-run patterns with when-to-use.

### interaction-design

**interaction-design/skills/form-design** - 650 words, ~1,010 tok. ADAPT. Scores 4/4/3/3/4.
- Take: input-type table, validate on blur, error next to field plus linked summary, `aria-describedby`, multi-step rules.
- Gaps: no `autocomplete` tokens (WCAG 1.3.5), no redundant entry (3.3.7), no accessible authentication or paste support (3.3.8), no `aria-invalid`. "Mark optional, not required" is contested; do not copy as a rule.

**interaction-design/skills/state-machine** - 304 words, ~495 tok. REFERENCE. Scores 3/4/2/3/5. Output 2: no schema. Take the 6-step modelling approach, "every state should have a way out", "map each state to a UI representation".

**interaction-design/skills/error-handling-ux** (307) and **loading-states** (270): REFERENCE. Useful skeletons (prevent, detect, communicate, recover; duration bands).

Against our nine required states: loading, empty, error, success, disabled are touched. Permission-denied gets one line. Offline, partial-data, destructive-action confirmation versus undo are absent or contradictory. Focus management has no owner in the plugin.

### wireframe-design

**prototyping-testing/skills/wireframe-spec** - 244 words, ~440 tok. REFERENCE. Scores 3/3/2/3/5. Output 2: no format, no example. Take grayscale only, real labels on navigation and buttons, content priority numbers, multiple states. No screen IDs, no link to flows, no "structure unresolved, stop" rule.

### ux-writing (localization, RTL, text expansion)

**design-systems/skills/localization-design** - 770 words, ~1,330 tok. ADAPT with corrections. Scores 4/4/3/3/4.
- Take: what mirrors and what does not, logical properties, non-Latin typography, `Intl` formatting, pseudo-localization, test with one RTL and one long locale.
- Corrections needed:
  1. Line 29 says `padding-block-end` "flips automatically with `dir=rtl`". Only inline-axis properties respond to direction; block-axis ones do not.
  2. Lines 11-23 give flat expansion percentages and test navigation at 130%. W3C's article (IBM figures) says short strings expand most: up to 10 characters 200-300%, 11-20 characters 180-200%, over 70 characters 130%. Navigation and buttons are exactly the short case.
  3. "Arabic -20-30%" has no source and was not confirmed. Colour-meaning table is unsourced generalisation; do not copy.
- Gaps: no plurals/ICU MessageFormat, no string concatenation rule, no bidi isolation (`<bdi>`, `dir="auto"`), no `lang` attribute (WCAG 3.1.1/3.1.2), no taller line heights.

**designer-toolkit/skills/ux-writing** - 329 words, ~520 tok. REFERENCE. Scores 3/3/2/3/4. Output 2: rules with no before/after pairs. Localization is one bullet. Add the "Copy Voice by State" table from `interfaces-that-feel`.

### design-system

**design-systems/skills/motion-system** - 676 words, ~1,130 tok. ADAPT. Scores 4/4/4/4/4.
- Take: duration and easing token tables as defaults, choreography rules, one global reduced-motion override.
- Conflict: `animation-principles` gives other duration bands and a 700 ms sequence limit versus 500 ms here. Use only this one.

REFERENCE: `design-system-governance` (entry criteria, deprecation), `component-spec` (8 parts), `design-token` (three tiers), `theming-system`, `spacing-system` (density modes), `color-system` (contrast numbers are right), `design-token-audit`, `design-debt-audit`, `readable-measure`.
Missing: a token file format (DTCG/JSON), detection and precedence of an existing system (open issue #58 asks for exactly this), component inventory from code, breakpoints beyond defaults.

### visual-design

**prototyping-testing/skills/parallel-concepts** - 631 words, ~935 tok. ADAPT. Scores 3/5/3/4/4.
- Take: the distinctness test ("does the user do something different?") with five axes, comparable fidelity, no strawman options.
- Fix the citation (see section 4). Note it holds visual language constant on purpose, so for visual directions we need our own axes.

**prototyping-testing/skills/concept-selection** - 587 words, ~865 tok. ADAPT. Scores 3/5/4/4/4.
- Take: criteria fixed before comparison, threshold vs trade-off, weak/strong criterion table, name what the winner costs, record for each rejected concept (tested what, lost on what, what revives it). Fits our approval gates and decision log directly.

REFERENCE: `visual-hierarchy`, `law-of-common-region` (weakest container that works), `law-of-proximity`, `law-of-similarity`, `design-principles`, `jakobs-law`, `platform-conventions` (table is handy, facts partly stale).
Missing: any guidance against generic AI-looking output, palette or type direction, brand input.

### ux-critique

**visual-critique/skills/** critique-affordance (489 words, ~820 tok), critique-information-density (532, ~860), critique-color (472, ~800), critique-typography (517, ~840), critique-visual-hierarchy (383, ~620). ADAPT, merged into one rubric. Scores 4/4/3/4/3.
- All seven share one format: four dimensions, question list, Observation / Problem / Fix, rating `pass / minor issue / major issue`, common failures. The commands add P1/P2/P3 ranking with definitions.
- Take: the questions and the separation of neutral observation from problem.
- Gaps: no evidence field (screenshot, selector, coordinates), no confidence, no affected flow, no independence from the designer, no user-goal input. `critique-color` demands an "actual measured ratio" but gives no way to measure, so an agent looking at an image will estimate.
- `critique-brand-consistency`: copy one rule, "If a file is missing, note this and skip that dimension - do not invent brand rules."
- `heuristic-evaluation` (293 words) REFERENCE: Nielsen list, 0-4 severity, evaluate independently before comparing.

### accessibility-review

No usable source. **accessibility-audit** (185 words, ~345 tok) REJECT: 2/2/2/2/5. It names WCAG 2.2 and POUR but lists no success criterion, no level, no test. **accessibility-test-plan** (277 words, ~475 tok) REFERENCE, 3/3/3/3/5: four layers (automated, manual, AT, disabled users), test matrix, "automated testing is necessary but not sufficient". Its "WCAG Criteria Checklist" section is one sentence. The `/evaluate` command calls this planning skill for an accessibility *evaluation*, so that step yields a plan, not findings.

### usability-testing

**design-research/skills/usability-test-plan** (228 words, ~410 tok), **prototyping-testing/skills/test-scenario** (266, ~440), **click-test-plan** (261, ~430), **heuristic-evaluation**. All REFERENCE, about 3/3/3/3/5. Best part: `test-scenario` "Scenario Writing Rules" (user's language, motivation not instructions, one goal, do not reveal the path) and its success criteria. Missing: cognitive walkthrough, simulated-vs-real labelling, results template, ethics/consent.

### design-handoff

**design-ops/skills/handoff-spec** - 278 words, ~505 tok. REFERENCE. Scores 3/3/2/3/5. Output 2: section names only. **design-qa-checklist** - 335 words, ~545 tok. REFERENCE. 3/3/2/3/4. Output 2: checks with no way to check (open issue #59 says the same). No acceptance criteria, requirement mapping or state matrix.

## 3. Manifests, commands, scripts, licensing

- Manifests: valid, minimal, all `"license": "MIT"`. Marketplace `designer-skills` 2.0.0 also lists 24 plugins from four sibling repos by git URL with **no ref or sha**, so installs from it float. All four siblings are MIT per GitHub.
- Marketplace text claims skills a plugin does not hold: ux-strategy advertises "navigation patterns, user flows, task analysis" (open PR #57 addresses this).
- Commands: thin chains, "step N using `x` skill". No input checks, no saved artifacts, no gates. Two different `/test-plan` commands exist (design-research, prototyping-testing); bare `/test-plan` references are ambiguous.
- `/start-here` is a good small router: one entry command, never a menu, one question at most, says when nothing fits. It also routes to the author's sibling collections.
- Hooks: none. Tests: none for skills. CI runs linters only.
- Scripts are repo maintenance, not loaded by agents. `git ls-files` and an opt-in `git ls-remote` are the only subprocesses seen; no script was run. Two ideas to reuse (write our own): `lint-frontmatter.py` requires a "Use when" sentence, under 400 characters, and resolves every cross-reference; `check-contribution-safety.py` flags new links, install commands, MCP config, hidden Unicode and HTML comments.
- `.gemini/extensions/*/GEMINI.md` repeat all skills in 9 files (315 KB). Ignore.

**Third-party content**
- 9-word overlap search against every other upstream clone's Markdown: no block copying found. Largest hit is a generic spacing scale shared with gstack (17 overlapping windows, one line).
- 6-word overlap against 14 lawsofux.com pages: short fragments only. `jakobs-law` quotes the well-known Nielsen sentence and credits Nielsen. The law set mirrors Laws of UX by name but does not credit that site.
- Two skill names (`interview-script`, `summarize-interview`) and the `$ARGUMENTS` / Domain Context / Further Reading layout match phuryn/pm-skills (MIT, created six days earlier). Text of the four closest pairs differs; the resemblance is structural. No license issue seen.
- `business-design` credits Alen Faljic, d.MBA, "the strategic thinking framework that underpins this skill". No permission or license statement. We reject it anyway.
- Limit: this cannot rule out copying from books or sites I did not compare.

## 4. Factual checks

### WCAG
| Claim | Where | Result |
|---|---|---|
| Large text = "18px+ regular, 14px+ bold" | `visual-critique/skills/critique-color/SKILL.md:12` | **Wrong.** WCAG says 18 *point* or 14 point bold, about 24 px and 18.7 px. The skill would pass failing text at 3:1. Open upstream PR #56 since 2026-11-10, not merged. |
| Target size | `critique-affordance:15`, `icon-system:22`, `design-qa-checklist:26`, `responsive-design:25` | 44x44 px given as a flat minimum with no source. It is not the AA rule. AA 2.5.8 is 24x24 CSS px with exceptions; 44x44 is AAA 2.5.5 and an Apple guideline. Fine as our own touch target, wrong as a conformance failure. |
| "24x24px minimum for pointer" | `fitts-law:17` | Right number, no WCAG reference, and implies touch is separate. 2.5.8 covers all pointer input, touch included. |
| New 2.2 criteria 2.4.11, 2.5.7, 3.3.7, 3.3.8 | whole repo | **None is mentioned anywhere**, by number or name. `gesture-patterns` has the non-gesture alternative idea without citing 2.5.7. |
| 4.1.1 removed | whole repo | Not mentioned, so no error. Confirmed removed in WCAG 2.2. |
| Contrast 4.5:1, 3:1, 7:1 | `color-system`, `critique-typography`, `dark-mode-design` | Correct. |
| Placeholder "and disabled states failing contrast" | `critique-color:15` | Inactive components are exempt from 1.4.3; treat as advice only. |
| Automated tools catch "30-40%" | `accessibility-test-plan:12` | Unsourced. Published estimates differ by method; not verified. Do not quote. |
| "WCAG 2.2 AA" named | `accessibility-audit`, `/audit-system` | Named only, no criteria. |

### UX laws and evidence
| Skill | Finding |
|---|---|
| zeigarnik-effect | Overclaims. States as fact that people remember unfinished tasks better. A 2025 meta-analysis (Ghibellini and Meier, doi 10.1057/s41599-025-05000-w) concludes the memory effect "lacks universal validity"; the tendency to resume tasks holds. Read through search results, the article page returned 503. Also a dark-pattern risk ("return hooks"), though the skill warns against abuse. |
| doherty-threshold | Attributes "under 400ms" to Doherty and Thadani 1982. I could not open the paper, and secondary sources disagree on whether the number is in it. Treat as a design target. It also says never show a loader under 400 ms, while `loading-states` prescribes one from 100 ms. |
| peak-end-rule | "Users will rate a 10-minute experience that ended well above a 5-minute one that ended poorly" is a promise the research does not make (my judgment). |
| serial-position-effect | Turns a list-recall effect into rigid rules ("never in the middle"). Menus stay visible, so recall is the wrong model. Contradicts `von-restorff-effect`, which highlights a pricing tier. |
| law-of-proximity | Description says spacing groups "more strongly than any other cue". Palmer 1992 found common region can override proximity. |
| parallel-concepts | **Wrong citation**: "Dow, Glienke and Klemmer, 2010". The paper is Dow, Glassco, Kass, Schwarz, Schwartz and Klemmer. The finding is summarised correctly. |
| fitts-law | Formula right. "Destructive action: small and distant" (line 38) is harmful: it trades accessibility for safety. Use separation, confirmation or undo. |
| hicks-law, millers-law, teslers-law, jakobs-law | Sound, with caveats. `millers-law` correctly retires the 7 +/- 2 menu rule and cites Cowan. |
| information-architecture | 3-click rule, not supported (NN/g). |
| platform-conventions | Says Android tabs "do not maintain independent history by default". Android Navigation 2.4+ `NavigationUI` saves and restores a stack per tab by default. Lists the hamburger drawer as a primary structure; reports say Material 3 Expressive replaces it with an expanded rail. Other rows not verified. |
| dark-mode-design | "decrease eye strain" unsourced, not verified. |
| click-test-plan | "above 65%" benchmark unsourced, not verified. |

Internal contradictions: undo instead of "Are you sure?" (`feedback-patterns`) vs confirmation dialogs (`error-handling-ux`); 14 px mobile body (`critique-typography`) vs 16 px minimum (`typography-scale`); motion limits as above; toasts auto-dismiss in 3-5 s with no accessibility caveat.

### Fabrication risk
- **user-persona**: says ground in research, but requires a name, photo description, "one-line quote that captures their mindset" and a day-in-life story, wants it to "feel like a real person", and offers web search on the product as input. It never says stop or label when there is no data.
- **/design-research:discover**: "Run a full user research cycle" from a product name. It creates personas, empathy map and journey, then suggests interviews to *validate* them. This is simulated research presented as research. INDEX.md recommends it for "starting something from nothing".
- **empathy-map**: "use actual quotes where available" under Says allows invented quotes.
- **journey-map**: scores emotions with no evidence requirement.
- Good counter-examples: `critique-brand-consistency` (skip, do not invent), `summarize-interview` (stated vs inferred), `affinity-diagram` (participant IDs), `qual-quant-triangulation`.

## 5. Best source per target skill, and what is missing

| Target | Best here | Missing here |
|---|---|---|
| ux-research | qual-quant-triangulation, survey-design, interview-script table, affinity sampling rule | fact/assumption/simulated labels, stop when no data |
| ux-blueprint | service-blueprint (weak) | screen inventory, roles, priorities, traceability |
| information-architecture | navigation-patterns, search-ux | tree-test analysis, a11y of nav and search, enterprise |
| user-flow-design | user-flow-diagram (thin) | Mermaid, machine-readable flow, recovery paths, coverage check |
| interaction-design | form-design | offline, permission, partial-data, focus, keyboard maps, state schema |
| wireframe-design | wireframe-spec (thin) | any wireframe format, link to flows, structural gate |
| ux-writing | localization-design | examples, plurals, bidi, `lang`, accessible names |
| design-system | motion-system | token format, reuse of existing system, inventory |
| visual-design | concept-selection, parallel-concepts | aesthetic direction, anti-generic rules |
| ux-critique | five visual-critique skills merged | evidence, measured contrast, independence, flow-level review |
| accessibility-review | none (accessibility-test-plan for layers) | every success criterion, tests, axe, automated/manual split |
| usability-testing | test-scenario | walkthrough, simulation label, results format |
| design-handoff | handoff-spec (thin) | acceptance criteria, state matrix, traceability |
| ux-brief | design-brief (166 words) | use another source |
| prototype-design | prototype-strategy (fidelity by question) | providers, briefs, revisions |
| ux-verification | design-qa-checklist categories | everything executable |

Sibling worth a look: `Owl-Listener/inclusive-design-skills` (MIT, 120 stars) has skills named touch-target-design, keyboard-navigation, motion-sensitivity, form-labelling, compliance-mapping. Seen as file names only, content not reviewed.

## 6. Installed copy vs clone

- `installed_plugins.json` records commit `20e34c4a` (2026-08-08), installed 2026-08-26. The clone is 10 commits ahead.
- Missing from the installed copy: `behavioural-analytics`, `qual-quant-triangulation`, `parallel-concepts`, `concept-selection`, commands `/start-here` and `/explore-options`, and matching README text. So 107 skills installed, 111 in the clone. Every other installed skill and command file is identical (line endings ignored).
- **Version numbers did not move**: both sides say 1.0.0 (visual-critique 1.1.0). CHANGELOG stops at 1.0.1 with "97 skills". Version strings cannot be used to detect or pin this plugin; use the commit.
- `designer-skills` does not appear in the user `settings.json`, so the plugins look installed but not enabled at user level. Project-level settings were not checked.
- Name clash: installed skills `information-architecture` and `ux-writing` have the same names as two of ours, and the plugin `interaction-design` shares a third. Plugin prefixes keep them apart, but descriptions would compete for routing if both are enabled.

## 7. Not verified

Doherty and Thadani original text (TLS error, not bypassed); Zeigarnik article body; first-click 65%, automated 30-40%, eye strain, Arabic contraction and colour-meaning claims; most iOS/Material rows; live behaviour of any skill or command; sibling repo contents.

Sources: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [W3C text size](https://www.w3.org/International/articles/article-text-size), [NN/g 3-click](https://www.nngroup.com/articles/3-click-rule/), [Parallel prototyping PDF](https://cs303.stanford.edu/papers/ParallelPrototyping2010-final.pdf), [Zeigarnik meta-analysis record](https://ideas.repec.org/a/pal/palcom/v12y2025i1d10.1057_s41599-025-05000-w.html), [Palmer 1992](https://pubmed.ncbi.nlm.nih.gov/1516361/), [Android back stacks](https://developer.android.com/guide/navigation/backstack/multi-back-stacks), [Material drawer change](https://9to5google.com/2025/05/14/material-3-expressive-navigation/).
