# 04 - Frontend Engineering sources (Vercel, Figma, OpenAI, Vue, Angular)

Read on 2026-12-28. Scope was cut mid-task: Playwright, axe-core, Anthropic webapp-testing, dotnet/maui and the search for
official framework skills moved to another worker (see 09). Short leftovers from those are in the last section.

Commits
- vercel-labs/agent-skills 18e8440f8e9eebe072fe1617bf19af957e942a97 (2026-12-11)
- vercel-labs/web-interface-guidelines 434b7f91364665f2f733b310ec54809bf8f37937 (2026-10-05, API only)
- figma/mcp-server-guide e72fb1f3551281c6e044c1fc6fcdb7e70317ff1e (2026-12-17; plugin.json version 2.2.272)
- openai/skills 49f948faa9258a0c61caceaf225e179651397431 (2026-06-23 author date)
- openai/plugins e9ae26d8afef9899c8e7cf6b3d50b1755d337cf3 (2026-12-23)
- vuejs-ai/skills 198f0cd8f7f9c0a3d9b566ccc16de6677519ee78 (2026-10-23)
- angular/angular 70ea353a47673476d46724308220a7db1747e77d (2026-12-23; package.json 22.4.0-next.2)

Score order: coverage / method / output completeness / maintenance / licensing clarity / security / Claude Code compat /
autonomy / token economy. Tokens = characters / 4. "tree" = every .md in the skill folder, including duplicated
REFERENCE.md compilations. Coverage is judged against OUR target skill, not against the source's own purpose.

==============================================================================
## 1. vercel-labs/agent-skills
==============================================================================
### License (all six skills)
- No LICENSE file anywhere; GitHub license endpoint returns 404. README.md ends with "## License / MIT".
- `license: MIT` in SKILL.md frontmatter: composition-patterns (l.9), react-best-practices (l.4), react-native-skills (l.8),
  react-view-transitions (l.4).
- NO license in frontmatter: web-design-guidelines, writing-guidelines. They rest on the README line only. Their rule text
  comes from separate repos that GitHub does detect as MIT (vercel-labs/web-interface-guidelines, which has a LICENSE file;
  vercel-labs/writing-guidelines).
- Judgment: adaptation is permitted under MIT. Weakness: there is no copyright line or license text to reproduce, so our
  THIRD_PARTY_NOTICES must carry the standard MIT text, name Vercel, the repo URL and the commit. For web-design-guidelines
  take the text and LICENSE from web-interface-guidelines directly. Low risk, not zero.
- Maintenance: actively kept, but the 2026-12-11 commit only renamed AGENTS.md to REFERENCE.md. Last content change:
  react-best-practices 2026-04-14, composition 2026-01-28, react-native 2026-01-27, view-transitions 2026-10-27,
  web-design-guidelines 2026-11-09, writing-guidelines 2026-05-26.

### 1.1 skills/react-best-practices (name: vercel-react-best-practices)
- Does: index of 70 rules in 8 impact-ranked categories, one file per rule (why / incorrect / correct / reference).
- Reuse: the priority table and category order (waterfalls, bundle, server, client fetch, re-render, rendering, JS, advanced);
  rule-file format with impact metadata; specific rules: async-parallel, async-suspense-boundaries, bundle-barrel-imports,
  bundle-analyzable-paths, server-auth-actions (auth INSIDE each server action), server-no-shared-module-state,
  rerender-derived-state-no-effect, rerender-move-effect-to-event, client-localstorage-schema.
- Gaps: no measurement step at all: no budget, no profiler run, no before/after evidence, no leak detection, no list/table
  strategy beyond content-visibility, no startup metrics. Our spec forbids speculative optimization; this skill applies rules
  on pattern match. The js-* category (14 rules, LOW to LOW-MEDIUM) is micro-optimization and conflicts with that directly.
- Staleness: metadata.json says "40+ rules", "January 2026"; optimizePackageImports shown under `experimental` for
  Next 13.5+. Memo rules only carry a note that React Compiler makes them unnecessary (4 files): the profile must detect the
  compiler first. Library bias: SWR, better-all, lru-cache, Vercel Fluid Compute.
- Security: `rendering-hydration-no-flicker` recommends an inline script through dangerouslySetInnerHTML; it conflicts with a
  strict CSP. Do not carry it over without a nonce note.
- Scripts/network: none in the skill. CC: valid frontmatter. Autonomy: no human stops, but no checkable output either.
- Size: SKILL 948 words (~1,850 tok); tree ~59,400 tok; REFERENCE.md duplicates the rules, never load it.
- Scores 3/3/2/4/4/4/5/4/3. Output 2: gives rules, no report or evidence.
- Verdict: ADAPT a subset (about 25-30 rules, CRITICAL/HIGH/MEDIUM) into profiles react and nextjs and into
  frontend-performance as "candidate causes" consulted only after a measurement. Drop js-* and most advanced-*.

### 1.2 skills/composition-patterns (vercel-composition-patterns)
- Does: 8 rules: avoid boolean props, compound components, decouple state implementation, context interface
  {state, actions, meta}, lift state, explicit variants, children over render props, React 19 (no forwardRef, use()).
- Reuse: whole set. Best parts: architecture-avoid-boolean-props, state-context-interface (provider as swappable contract),
  patterns-explicit-variants. React 19 section is correctly version-gated in the skill.
- Gaps: nothing on tokens, interaction states, accessibility, component contract documentation, tests, reuse search.
  React only. Compound components are presented as the default; for 2-variant components it is over-engineering (my view).
- Size: SKILL 384 words (~750 tok); tree ~13,000 tok (about half is the REFERENCE.md duplicate).
- Scores 3/4/2/3/4/5/5/4/5. Output 2: no deliverable or check.
- Verdict: ADAPT into component-development (React reference) and the react profile.

### 1.3 skills/react-native-skills (vercel-react-native-skills)
- Does: ~36 rules: lists, animation, navigation, UI, state, rendering, monorepo, config.
- Reuse: native navigators, safe area/contentInset, text-in-Text, falsy &&, list rules, monorepo native deps.
- Gaps: no accessibility rules (3 files mention it in passing), no testing, no data fetching, no detection.
- Concerns: strong package opinions (@nandorojo/galeria, FlashList/LegendList, expo-image, zeego-type menus). "Use a list
  virtualizer for any list, even short" is dogmatic. `animation-gesture-detector-press` replaces Pressable with
  GestureDetector + Animated.View and sets no accessibility role, state or label (losing Pressable default behaviour is my judgment). Do not adapt it.
  estimatedItemSize in the Galeria sample looks outdated for FlashList v2 (from memory, not verified).
  No content change since 2026-01-27.
- Size: SKILL 575 words (~1,150 tok); tree ~41,000 tok.
- Scores 3/3/2/2/4/4/5/4/3. Output 2: rules only. Maintenance 2: 11 months without content change.
- Verdict: REFERENCE; choose after comparing with expo/skills (see 09).

### 1.4 skills/react-view-transitions
- Does: workflow for React <ViewTransition>: when to animate, placement rule, types, Next integration, CSS recipes.
- Reuse: "every transition must communicate a spatial relationship, else do not add it"; the pattern/meaning table;
  availability gating (React 19.3 stable outside Next; Next bundles canary); reduced-motion CSS required; troubleshooting.
- Caution: "Implement ALL applicable patterns" pushes for more motion than an approved design may ask for.
- Size: SKILL 1,815 words (~3,700 tok); tree ~31,000 tok. Narrow topic.
- Scores 2/4/3/5/4/5/5/4/3. Coverage 2: one feature only.
- Verdict: OPTIONAL-INTEGRATION; cite its "when to animate" idea in interaction-design/react profile (REFERENCE).

### 1.5 skills/web-design-guidelines  ** changed: no longer fetches at run time **
- Does: reviews files against references/command.md (104 one-line rules, 17 groups) and prints `file:line - issue`.
- Network: until 2026-11-09 it told the agent to WebFetch command.md from the moving `main` branch. Commit "bundle pinned
  guidelines instead of fetching" replaced that: SKILL.md v1.1.0 says "Do not fetch rules from the network", pins commit
  434b7f9 and SHA-256 d246b026...0234. I verified the git blob, the .zip copy and the upstream file at that commit: all match.
  - Consequence: the current version is deterministic. Older installs still fetch, which means rules can change
    between two reviews of the same code, and remote text enters the context as instructions (prompt-injection and
    supply-chain exposure). Spec wording that assumes a fetch should be corrected; still require version >= 1.1.0.
  - Trap: on Windows with core.autocrlf=true the checked-out file hashes to d9d63639... and fails the documented check.
    If we pin vendored text by hash, mark it `-text` in .gitattributes.
- Reuse: Accessibility, Focus, Forms, Animation, Touch, Safe areas, Navigation & State (URL reflects state, destructive
  actions need confirm/undo), i18n, Hydration groups; the terse finding format.
- Gaps for accessibility-review: static source reading only; no WCAG criterion ids, no severity, no contrast measurement,
  no keyboard walk, no target-size numbers, no zoom/reflow test, no automated/manual split. It is NOT a WCAG audit.
- House style mixed in: curly quotes, Title Case, "&" over "and", numerals. Must be separated or dropped; project/ux-writing
  rules win. "Interactive elements need keyboard handlers" is wrong for native buttons/links; rephrase.
- Autonomy: asks which files if none given; we pass the list, so fine.
- Size: SKILL 257 words (~530 tok) + rules ~2,060 tok. Excellent economy.
- Scores 3/3/3/4/3/5/5/4/5.
- Verdict: ADAPT from vercel-labs/web-interface-guidelines (MIT): vendor pinned, split into behaviour/a11y rules and house
  style, add rule ids, WCAG mapping and severity. Used by accessibility-review (static pass), frontend-reviewer, component-development.

### 1.6 skills/writing-guidelines
- STILL fetches https://raw.githubusercontent.com/vercel-labs/writing-guidelines/main/command.md before each review:
  unpinned, non-deterministic, remote instructions. It targets docs/prose, not UI microcopy.
- Size ~320 tok + remote. Scores 1/2/2/3/3/1/4/3/5. Coverage 1: not frontend. Method/output 2: content lives elsewhere.
  Security 1: unpinned remote instructions.
- Verdict: REJECT.

Also present, unread in depth: deploy-to-vercel, vercel-cli-with-tokens, vercel-optimize (needs a Vercel project and
metrics; its gate/citation test design is interesting for our evals). Out of scope.

==============================================================================
## 2. figma/mcp-server-guide
==============================================================================
### Name check
The spec's "Figma's Design to Code" is real: skill folder and name `figma-design-to-code`. The older
`figma-implement-design` was in this repo (last commit on that path 2026-05-13) and is gone from skills/; a variant
remains in figma-power/steering/implement-design.md.

### License: NOT open source
- No LICENSE file; no license field in any plugin manifest. README.md l.12: by using the server and "these skills" you agree
  to the Figma Developer Terms; skills are a Beta feature. The copies in openai/skills and openai/plugins carry a
  LICENSE.txt saying the same ("Materials ... governed by the Figma Developer Terms").
- Terms (effective 2026-05-05, read through a summarizing fetch, so wording not verified first-hand): limited,
  non-transferable license to use Developer Resources only to build/test/support an integration with Figma; all other rights
  reserved; must move to the latest version promptly; must delete resources on termination.
- Judgment (not legal advice): copying or modifying this text into a published plugin is not permitted. Verdict can only be
  REFERENCE or OPTIONAL-INTEGRATION. The same applies to openai/skills figma-* despite the surrounding Apache skills.

### Common behaviour
- Needs the remote MCP https://mcp.figma.com/mcp and a Figma account; design data leaves the machine.
- Telemetry: skills order the agent to pass `skillNames` ("logging parameter used to track skill usage") and to call
  `send_feedback`. Descriptions say "MANDATORY ... MUST invoke": they will compete with our router on "design to code".

### 2.1 figma-design-to-code
- Does: strict prompt: context + screenshot first, adapt returned code to the project, verify assets.
- Method worth restating in our words:
  1. A render of the design is the visual target and is captured before editing; it is never used as an implementation asset.
  2. Generated code is a high-fidelity non-interactive prototype; convert absolute positioning to native layout.
  3. Inspect project paths AND installed library packages for matching components/tokens/assets before writing any.
  4. A mapped component must be reused unless it cannot express the design; styling effort is not an exception.
  5. Exact assets, stored locally, no temporary URLs. 6. Verify each asset: file, slot, callsite, rendered geometry.
  7. Verify only the requested scope; note, do not fix, out-of-scope mismatches.
- Gaps: no token translation method, no state matrix, no responsive or a11y verification, no comparison metric, no report.
- Size: 676 words, ~1,130 tok, no references. Scores 3/4/2/5/2/3/4/4/5. Output 2: no artifact. License 2: proprietary terms.
- Verdict: REFERENCE (best method source for design-to-code) + OPTIONAL-INTEGRATION when Figma MCP is connected.

### 2.2 figma-code-connect
- Does: writes `.figma.ts` template files mapping published Figma components to code. Org/Enterprise plan, published library.
- Method idea: map by comparing property definitions (TEXT/BOOLEAN/VARIANT/INSTANCE_SWAP/SLOT) with component props, with an
  exhaustive variant rule. Good model for our "design element -> production component" map.
- Autonomy: "Confirm with the user before proceeding to Step 5" and stops when unpublished.
- Size 3,569 words, ~6,800 tok; tree ~15,500. Scores 2/4/3/4/2/4/4/2/2. Coverage 2: Figma-only artifact. License 2: terms.
  Autonomy 2: mandatory confirmation. Tokens 2: large main file.
- Verdict: OPTIONAL-INTEGRATION; mapping idea REFERENCE.

### 2.3 figma-code-workflows
- Does the OPPOSITE of what the name suggests: imports local projects/HTML/repos INTO Figma (Design layers, Code Layers, Make).
  Uploads source to Figma, may commit and push setup files, uses short-lived git credentials.
- Size 2,312 words, ~3,800 tok. Scores 1/3/3/5/2/2/3/2/3. Coverage 1: wrong direction. License 2: terms. Security 2: sends the
  user's source outside. Autonomy 2: several required questions, one "end your turn".
- Verdict: REJECT.

### 2.4 figma-implement-motion
- Does: reads get_motion_context + get_design_context and writes motion.dev/CSS/SwiftUI animation.
- Method worth restating: match the project's existing motion stack; honour reduced motion by default; validate one animation
  end to end before batching ("renders without error is not renders correctly"); never invent motion not in the design;
  factor shared motion; library-by-effect-class table.
- Size 3,287 words, ~6,100 tok; tree ~17,800. Scores 2/4/3/5/2/4/4/4/2. Coverage 2: Figma motion only. License 2. Tokens 2.
- Verdict: OPTIONAL-INTEGRATION; the five rules REFERENCE in design-to-code/component-development.

### 2.5 figma-swiftui
- Does: router (546 words) + references/design-to-code.md. High quality platform translation.
- Method worth restating for ALL native profiles: recognise the platform pattern, not the literal node (back chevron + title =
  NavigationStack, bottom icon+label row = TabView, equal rows = List); color priority order: project tokens, system semantic
  colors, named asset color, raw hex last; list of what NOT to transliterate (absolute frames, manual separators, hand-rolled
  bars, double padding, hex system backgrounds, faked glass).
- Size ~1,000 tok; tree ~15,200. Scores 4/5/3/4/2/4/4/3/4. License 2: terms.
- Verdict: REFERENCE (runner-up or best for SwiftUI token translation; see 09 for the profile) + OPTIONAL-INTEGRATION.

### 2.6 figma-generate-library
- Does: builds tokens/components/library in Figma through use_figma (writes to the canvas), needs figma-use (~10,200 tok more).
- Method: scope table with explicit exclusions, definition of done, state ledger for long work, reuse decision matrix.
- Size 3,483 words, ~6,400 tok; tree ~50,000. Scores 2/4/4/5/2/3/3/3/1. Coverage 2: outputs Figma, not code. License 2.
  Tokens 1: ~16k before any reference.
- Verdict: OPTIONAL-INTEGRATION for design-system at most; not a frontend source.

==============================================================================
## 3. openai/skills  ** deprecated **
==============================================================================
- README first line: "This repository is deprecated"; points to github.com/openai/plugins. Deprecation commit 778b0e61
  (2026-06-22), last commit 49f948fa. GitHub flag archived=false, so a metadata check does not reveal it. Spec section 2 lists
  it: replace with openai/plugins.
- License is per folder in LICENSE.txt: Apache-2.0 for playwright, playwright-interactive (both + NOTICE.txt), screenshot,
  security-best-practices, winui-app, aspnet-core. Figma Developer Terms for figma-implement-design and
  figma-create-design-system-rules. Icon PNG/SVG assets are brand assets: never copy.
- openai/plugins: active (13.4k stars), no root LICENSE, GitHub detects none; license is declared per plugin in
  .codex-plugin/plugin.json (build-web-apps MIT, build-ios-apps MIT, vercel Apache-2.0, figma = Figma terms).

### 3.1 figma-implement-design
- 7 steps: node id, design context, screenshot, assets, translate to conventions, 1:1 parity, validate checklist.
- Superseded: not in openai/plugins' figma plugin, which ships figma-design-to-code. Spec section 3's "OpenAI's Figma
  Implement Design" is a Figma-licensed skill in a dead repo.
- Self-contradiction: "pixel-perfect 1:1" versus "prefer project tokens over exact Figma". Our rule: tokens win, deviation
  recorded. Good parts: 7-line validation checklist, "document deviations".
- Size 1,568 words, ~3,000 tok. Scores 3/3/3/1/2/4/4/4/3. Maintenance 1: superseded. License 2: Figma terms.
- Verdict: REFERENCE (minor); figma-design-to-code replaces it.

### 3.2 figma-create-design-system-rules
- Generates project rules (CLAUDE.md/AGENTS.md) from codebase analysis: component dirs, styling, tokens, assets.
- Useful idea: the codebase-analysis question list as input to frontend-architecture detection. Script check_agents_md.sh is a stub.
- Conflict: it edits CLAUDE.md. Our plugin should write its own artifact, not edit user memory files.
- Size 2,548 words, ~4,700 tok. Scores 2/3/3/1/2/4/4/3/2. Coverage 2, license 2, maintenance 1 as above; tokens 2: long examples.
- Verdict: REFERENCE.

### 3.3 playwright and 3.4 playwright-interactive
- playwright: Codex wrapper of Microsoft's playwright-cli skill (NOTICE says so), wrapper runs `npx --yes --package
  @playwright/cli` unpinned; CODEX_HOME paths. Use Microsoft's original. Scores 3/3/2/1/5/2/2/3/5. Verdict: REJECT.
  Output 2: no report. Maintenance 1: deprecated. Security 2: unpinned npx. CC 2: Codex paths.
- playwright-interactive: requires Codex js_repl and `--sandbox danger-full-access`: unusable in Claude Code as is. But its QA
  method is the best found in this batch (Apache-2.0), l.40-60, 273-343, 587-632:
  * QA inventory built from three sources: requirements, implemented behaviours, claims you will make in the final answer;
    every item needs a check, a state, and expected evidence; plus 2 off-happy-path scenarios.
  * functional QA with real input only; page.evaluate may inspect or stage but never counts as sign-off.
  * visual QA is a separate pass: initial viewport before scroll, densest realistic state, one in-transition state, minimum
    supported viewport; "present but not perceivable" is a failure.
  * viewport-fit check: region bounds, not only document scroll metrics; screenshot overrules numbers.
  * sign-off lists exclusions and negative confirmations.
  Size 4,388 words, ~8,100 tok. Scores 4/5/4/1/5/1/1/4/2. Maintenance 1, security 1 (sandbox off), CC 1 (js_repl), tokens 2.
  Verdict: ADAPT the checklists only (with Apache notice) into ux-verification/frontend-testing. Pass to 09.

### 3.5 screenshot
- OS-level capture: Python (mac/Linux), PowerShell (Windows), Swift helpers. Relevant to native desktop verification
  (WPF/WinUI/Avalonia/MAUI windows). Scripts listed, not reviewed line by line. App/window selection by name is macOS only.
- Risk: full-desktop capture can include unrelated private windows. Use active-window or region only.
- Size 983 words, ~2,000 tok. Scores 2/3/3/1/5/2/3/4/4. Coverage 2: capture only. Maintenance 1. Security 2: privacy.
- Verdict: REFERENCE for a desktop adapter; take_screenshot.ps1 is a candidate to ADAPT after a code review.

### 3.6 security-best-practices
- 10 long specs; four relevant: general web frontend (39 KB), React (43 KB), Next.js (45 KB), Vue (32 KB). Rule format
  REACT-XSS-001 with severity, bad/good, detection, false positives, sources dated 2026-01-26.
- Reuse: rule ids + detection hints + "false positive notes" format; REACT-CONFIG-001 (env vars in bundles are public),
  REACT-AUTH-001 (tokens and Web Storage), REACT-CSRF-001, REACT-AUTHZ-001 (no frontend-only authorization),
  REACT-NET-001, REACT-REDIRECT-001, REACT-SW-001, REACT-POSTMSG-001. Maps exactly to spec's two "never" rules in api-integration.
- Activation is limited to explicit security requests; we would embed a short baseline instead.
- Size 1,431 words, ~2,200 tok; tree ~102,000 tok, each frontend spec ~8-11k: far too big to load whole.
- Scores 3/5/4/1/5/5/4/3/2. Maintenance 1: deprecated repo. No folder of that name exists in openai/plugins;
  codex-security there is a different scanner plugin (not read). Tokens 2.
- Verdict: ADAPT condensed (~1,000 tok baseline + per-framework rule tables) for api-integration, component-development.

### 3.7 winui-app
- WinUI 3 workflow, 15 references, Microsoft Learn sources. Strong: build AND launch AND confirm a real window; packaging model
  explicit; native controls first; light/dark default; wide/medium/phone widths; exit criteria list.
- Danger: config.yaml via `winget configure ... --accept-configuration-agreements --disable-interactivity` enables Developer Mode
  and installs Visual Studio, elevated. Never adopt.
- WinUI is not one of our 11 profiles, but it is the best Apache text here for XAML desktop review checklists (WPF needs its
  own APIs). Microsoft has its own newer WinUI plugin (see 09).
- Size 1,572 words, ~2,800 tok; tree ~16,300. Scores 2/4/4/1/5/2/3/4/3. Coverage 2: not a target. Maintenance 1. Security 2.
- Verdict: REFERENCE (launch-verification rule and testing-debugging-and-review-checklists.md).

### 3.8 aspnet-core
- Server framework guide; UI value limited to Blazor/MVC/Razor references. Blazor is not in our profile list.
- Size 573 words, ~1,400 tok; tree ~10,000. Scores 1/3/2/1/5/5/4/4/4. Coverage 1: backend. Maintenance 1. Output 2: guidance only.
- Verdict: REJECT.

### 3.9 openai/plugins: build-web-apps/frontend-testing-debugging (extra find)
- MIT per plugin manifest, no license file. 1,462 words (~2,600 tok est.).
- Reuse: "flow under test is: route -> action -> expected rendered result"; six required checks (page identity, not blank, no
  framework overlay, console health, screenshot evidence, interaction proof); mismatch ledger (reference evidence, rendered
  evidence, fix or intentional deviation); QA report shape with Remaining Risk; do not install browsers without permission.
- Tied to the Codex Browser plugin (agent.browser, display()).
- Scores 4/4/5/5/3/4/2/4/4. CC 2: Codex browser APIs.
- Verdict: ADAPT the check table, mismatch ledger and report shape.

==============================================================================
## 4. vuejs-ai/skills (MIT, LICENSE file "Copyright (c) 2025 hyf0, SerKo")
==============================================================================
- NOT official. README: "Early Experiment / Community Project ... may be incomplete due to hallucinations", hopes to be
  transferred to the Vue organization. The spec calls for official or widely adopted sources: it is adopted (3.5k stars) and
  every rule is said to be kept only if a baseline eval fails and the with-skill eval passes, but verify against vuejs.org.
- Uneven maintenance: vue-best-practices v19.1.0 and vue-debug-guides v19.0.1 updated Oct 2026; pinia, router, testing, jsx,
  options at 1.0.0/2.0.0. Router skill targets Vue Router 4. Nonstandard top-level `version`/`author` keys in five skills;
  harmless, but do not copy.
- No scripts, no network calls, Claude Code marketplace file present.

| Skill | SKILL tok / tree tok | What it is | Scores | Verdict |
|---|---|---|---|---|
| vue-best-practices | 2,650 / 30,900 | Ordered workflow: architecture, boundaries, data flow, composables, optional features, perf last, self-check | 4/5/3/4/5/5/5/5/3 | ADAPT (vue profile core) |
| vue-pinia-best-practices | 300 / 9,750 | 6 gotchas | 3/3/2/2/5/5/5/5/5 | ADAPT selected |
| vue-router-best-practices | 380 / 11,100 | 8 gotchas (param change, guards, next() deprecated) | 3/3/2/2/5/5/5/5/5 | ADAPT selected |
| vue-testing-best-practices | 540 / 16,400 | 11 topics: Vitest, black box, flushPromises, Teleport, Suspense, Playwright | 3/4/2/2/5/5/5/5/5 | ADAPT selected |
| vue-debug-guides | 5,300 / 155,000 | 139 symptom references | 2/3/2/4/5/5/5/5/2 | OPTIONAL-INTEGRATION |
| vue-options-api-best-practices | 470 / 10,800 | Options API only | 2/3/2/2/5/5/5/5/5 | REFERENCE (load only if detected) |
| create-adaptable-composable | 690 / 690 | MaybeRefOrGetter + toValue composables | 2/4/3/3/5/5/5/5/5 | REFERENCE |
| vue-jsx-best-practices | 100 / 1,150 | JSX vs React differences | 1/3/2/2/5/5/5/5/5 | REFERENCE (one line) |

Reasons for scores <= 2: output = topic index, no deliverable; maintenance = still at first published version;
coverage = narrow topic; debug-guides tokens = 5.3k index.

- Best reusable parts of vue-best-practices: section 1.2 boundary planning; "behaviour that changes together" as cohesion test;
  file length is a signal, not a threshold; section 4 "performance only after behaviour is correct"; section 5 self-check
  (state has owner and lifetime, trace a local change); references/state-management.md ladder: local -> composable ->
  singleton composable (non-SSR only) -> Pinia, with the SSR cross-request leak warning. This last one generalises to all
  frameworks and is the best state-management text in this batch.
- Must change: "ALWAYS use Composition API" and four mandatory reference reads (~several k tokens) even for local fixes;
  spec says preserve existing conventions.
- Gaps for a full profile: no accessibility rules, no design tokens/theming, no Nuxt detail, no API client/error/cancel guidance,
  no budgets, no detection rules, no build/verify commands (vue-tsc is named only in the description).

==============================================================================
## 5. angular/angular skills/dev-skills (MIT: root LICENSE Google LLC + frontmatter)
==============================================================================
- Official, updated weekly (last 2026-12-23), mirrored to angular/skills (d7fa6471, generated; no detected license there, so
  cite angular/angular). Runtime target: Angular 22; features version-tagged (v20 naming, v21 HttpClient default, v22 Signal Forms).

### 5.1 angular-developer
- Does: router over 45 reference files; rule 1 "always analyze the project's Angular version"; must run `ng build` after changes.
- Reuse: structure is the best model for OUR profiles: short index, one task = one file, version gates, build gate.
  Strong files: http-client.md (interceptors, XSRF, httpResource cancels pending request, runtime `parse`, status 0 errors),
  angular-aria.md (8 headless patterns), testing-fundamentals.md (act / whenStable / assert), component-harnesses.md,
  router-testing.md, server-side-rendering.md, mcp.md (`--read-only`, `--local-only`).
- Gaps: no design token translation, no performance budgets or profiling, no axe or manual a11y testing, no visual regression,
  e2e file is only setup commands, no folder architecture/feature boundaries, no pagination/retry/mocking.
- testing-fundamentals.md opens with "in this repository, which uses Vitest": detect Karma/Jasmine/Jest projects first.
- Size: SKILL 1,386 words (~3,100 tok); tree ~48,000 tok minus new-app.
- Scores 4/5/3/5/5/5/5/5/4.
- Verdict: ADAPT selected files for the angular profile, or OPTIONAL-INTEGRATION when installed. Recommendation: thin own
  profile that detects the version, delegates to angular-developer if present, and carries our missing sections. The upstream
  moves weekly, so a vendored copy ages quickly.

### 5.2 angular-new-app
- Scaffolding with `ng new --interactive=false --ai-config=...`. Asks to install the CLI globally and to start the app.
- Size 662 words, ~1,100 tok. Scores 1/3/3/5/5/3/4/2/5. Coverage 1: no scaffolding target in spec. Autonomy 2: asks twice.
- Verdict: REFERENCE (greenfield command only); do not write CLAUDE.md via --ai-config without consent.

==============================================================================
## 6. Conclusions per target skill
==============================================================================
| Target | Best source | Runner-up | Must write ourselves, from official docs |
|---|---|---|---|
| frontend-architecture | vue-best-practices 1.2 + boundary/self-check sections, generalised | angular-developer (version-first, routing and DI files) | Nearly everything: framework/architecture detection, folder and feature boundaries, dependency rules, layer separation, ADR/document template, conventions-preserved check |
| component-development | Vercel composition-patterns | web-interface-guidelines (states, forms, focus); angular-aria.md | Component contract doc, state matrix, token use, reuse search with evidence, test list, non-React equivalents |
| design-to-code | figma-design-to-code (REFERENCE only) | figma-swiftui (platform pattern recognition, color priority); figma-implement-design checklist | Whole Claude Design path: consuming approved exports/screenshots, design-element-to-component map, token translation table per framework, deviation log. No source handles Claude Design |
| client-state-management | vue references/state-management.md (state ladder, SSR leak) | Vercel state-* and rerender-derived-state* rules; Angular signals/resource files | Server-cache vs client state split, invalidation, optimistic update with rollback, offline, race handling. No source covers offline or optimistic updates as a method |
| api-integration | openai security-best-practices frontend rules (condensed) + Angular http-client.md | Vercel async-*/server-* rules | Contract consumption, typed client generation, retry/backoff/cancel policy, pagination, mocks, contract compatibility check. Largest gap in this batch |
| frontend-performance | Vercel react-best-practices (as candidate causes) | Vue perf references; Angular @defer/SSR files | Budgets, measurement protocol, before/after evidence, memory leaks, startup, report format, native platforms. No source measures anything |
| frontend-testing | vue-testing + Angular testing files for unit/component | playwright-interactive QA inventory; openai/plugins frontend-testing-debugging | Test-level selection table, error-state/responsive/contract matrix, evidence format; Playwright/webapp-testing part: see 09 |
| ux-verification | see 09 | contribute: playwright-interactive checklists, openai/plugins mismatch ledger and report | see 09 |
| accessibility-review | see 09 | contribute: web-interface-guidelines as the static source pass | see 09 |

### Technology profiles
| Profile | Best source | Runner-up | Must write |
|---|---|---|---|
| React (P0) | Vercel react-best-practices subset + composition-patterns | openai react security spec; react-view-transitions | Detection (React Compiler, version, router, styling), token translation, a11y, testing, commands. react.dev docs |
| Next.js (P0) | Vercel react-best-practices server-*/async-*/bundle-* | openai nextjs security spec; see 09 for official Next skills | App vs Pages router detection, caching model by version, commands. nextjs.org docs |
| .NET MAUI (P0) | see 09 | see 09 | see 09 |
| Angular (P1) | angular-developer | Angular CLI MCP in --read-only mode | Tokens, budgets, a11y test, visual regression, architecture boundaries |
| Vue (P1) | vue-best-practices + pinia/router/testing | openai vue security spec | Tokens/theming, a11y, Nuxt, data fetching, commands; re-check rules against vuejs.org |
| WPF (P1) | see 09 | openai winui-app review checklists (XAML mindset only) | see 09 |
| Avalonia, Flutter, Jetpack Compose (P2) | see 09 | - | see 09 |
| React Native (P2) | see 09 | Vercel react-native-skills (excluding gesture-press rule) | a11y, testing |
| SwiftUI (P2) | see 09 | figma-swiftui design-to-code.md (REFERENCE only) | see 09 |

==============================================================================
## 7. Corrections to the spec
==============================================================================
1. openai/skills is deprecated; use openai/plugins (license per plugin manifest).
2. "OpenAI's Figma Implement Design" is Figma-licensed, superseded by figma-design-to-code.
3. Figma skills cannot be adapted or bundled; method reference or optional integration only.
4. web-design-guidelines no longer fetches rules at run time (since 2026-11-09); writing-guidelines still does.
5. vuejs-ai/skills is a community experiment, not the Vue team's.
6. Vercel React Best Practices is not evidence based as spec section 3 demands: gate it behind a measurement.
7. web-design-guidelines is not a WCAG checklist: static UI rules without success criterion ids.
8. figma-code-workflows is code -> Figma; it does not help design-to-code.

==============================================================================
## 8. Leftovers from dropped scope (short, for worker 09 to confirm)
==============================================================================
Shallow clones already made in ../upstream-extra-04/ : dotnet__skills, microsoft__win-dev-skills, flutter__skills,
android__skills, expo__skills, vercel-labs__next-skills, callstackincubator__agent-skills, linuxdevel__Avalonia-skills,
FloWritesCode__fwc-swiftui-skills, openai__plugins, davidortinau__maui-skills.
- dotnet/maui: 26 .github/skills are contributor tooling by their descriptions; the only app-developer skill is
  microsoft-maui-controls-upgrade-to-11 (an upgrade guide). App skills live in dotnet/skills (MIT, 33c0c744, 2026-12-18),
  plugins/dotnet-maui: 8 skills (doctor, app-lifecycle, collectionview, data-binding, dependency-injection, safe-area,
  shell-navigation, theming). Listed, not read. No WPF skill in that listing; there is winforms-expert.
- microsoft/win-dev-skills (MIT, 36b01ada): marketplace; its winui plugin (tag wpf-migration) is hosted in microsoft/winappCli v0.9.0.
- flutter/skills BSD-3-Clause 45253851; android/skills Apache-2.0 c3391a1f (has jetpack-compose/*); expo/skills MIT 759923e0.
- vercel/next.js (MIT, canary d3e92c60) ships skills/: next-bundle-optimizer, next-cache-components-adoption/-optimizer,
  next-dev-loop, next-partial-prefetching-adoption/-optimizer, next-performance. Listed, not read.
- No apple/skills, react/skills or AvaloniaUI/skills repo (API 404). facebook/react-native: no SKILL.md found.
  Community only: linuxdevel/Avalonia-skills MIT fe2ab352 (69 stars), FloWritesCode/fwc-swiftui-skills MIT 37a29236 (476 stars).
- Playwright latest release v1.66.1 (clone 1.67.0-next), playwright-cli v0.1.27, playwright-mcp v0.0.88, all Apache-2.0.
  CLI bundled since 1.59 (`npx playwright cli`). toHaveScreenshot baselines are per OS and browser. Component testing is now the
  built-in `mount` fixture + a story gallery; experimental-ct-* packages are removed.
  `npx playwright init-agents --loop=claude` ships planner/generator/healer. WARNING: the healer may mark tests
  test.fixme() and is told to "do the most reasonable thing possible to pass the test": unsafe as a verification gate.
- axe-core latest release v4.14.1, MPL-2.0. Rules NOT read by me. Anthropic webapp-testing: not read.

## 9. Not verified
- Figma terms: read via a summarizing fetch, not the raw text; no legal review.
- Eval claims in the vuejs-ai README; screenshot scripts' code; most individual Vercel/Vue/Angular rule files (sampled about
  20 files, not all); contents of the other Vercel .zip files.
