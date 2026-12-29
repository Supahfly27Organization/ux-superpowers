# Skill selection matrix

Which open-source skills we compared for our 24 skills and 11 technology profiles, which we chose, and what was built. Sources checked on
2026-12-28, [what was built](#7-what-was-built) on 2026-12-29.

> **Status: the 24 skills and one profile (React with Vite) are built.** Sections 2 to 5 are the choices from before the build. "Adapt" there
> means that we were ready to reuse text. We did not: every skill is written in our own words, and the sources gave methods only. No
> upstream skill has been run, so nothing here says that ours is better than its source.

**The short version**

- No upstream skill can be used as it is. None we reviewed combines stable IDs, machine-readable output, approval records and an independent reviewer, which our spec requires.
- The best sources for the UX half are **Intent** (structure, flows, states), **cuellarfr** (research, accessibility, state models) and **Impeccable** (critique, reading an existing design system).
- The frontend half is mostly ours to write. Upstream gives us component patterns, security rules and framework guidance.
- Four skills have no upstream base: `using-ux-superpowers`, `ux-blueprint`, `prototype-design` and `design-to-code`.
- The plan was to adapt upstream work for 18 of the 24 skills and 10 of the 11 profiles. In the end no text was taken over, see [section 7](#7-what-was-built).
- **No official app-development skill was found for WPF, SwiftUI or Avalonia.** SwiftUI and Avalonia start from community work that must be checked against the official docs.
- Sources that need a third-party system are discarded, following [decision D1](../spec/decisions.md). That removes every Figma skill. Free tools that need a separate vendor download are not used either. See [section 4](#4-rejected-or-restricted-sources).

## 1. How to read this

**Scores are judgments from reading the files, not from running the skills.** They run from 1 (poor) to 5 (strong). `n/s` means the research did not score it. The ten criteria come from section 2 of the [spec](../spec/ux-superpowers-spec.md):

| # | Column | Question |
|---|---|---|
| 1 | Cov | Does it cover what our skill needs? |
| 2 | Stars | Community adoption. This is the repository's GitHub star count, not a score |
| 3 | Maint | Is it actively maintained? |
| 4 | Method | Is the method sound? |
| 5 | Lic | Is the license clear and usable? |
| 6 | Sec | Is it free of security and dependency risks? |
| 7 | CC | Does it work in Claude Code? |
| 8 | Auto | Can it run without stopping for a person, with checkable output? |
| 9 | Tokens | Is it economical? 5 is small, 1 is very large |
| 10 | Output | Are its outputs complete? |

Two cautions when comparing rows:

- Coverage was scored against the target each researcher had in mind. A source listed under several targets carries the same scores each time.
- Several researchers scored different packs, so a one-point difference between packs means little.

**Verdicts**

- **Adapt:** reuse text or structure, with attribution.
- **Method only:** learn from it, but write our own text.
- **Write our own:** no suitable base.
- **Project dependency:** run the copy the project already has. We never install, bundle or copy it.

### Pinned sources

Stars are from GitHub on 2026-12-28.

| Repository | Reviewed commit | Commit date | Stars | License that governs the files |
|---|---|---|---|---|
| ghaida/intent | `1c892613256656df4afe90c220774562ebc7b8d8` | 2026-12-11 | 328 | CC0-1.0 |
| pbakaus/impeccable | `4216d6b1d942f86182a098b63badabaff4019138` | 2026-12-28 | 132,004 | Apache-2.0, plus `NOTICE.md` |
| cuellarfr/design-skills | `7e25e66e87f64f9d3dea22198f9e29937e7c48f5` | 2026-09-30 | 183 | MIT, with exceptions (section 5) |
| anthropics/knowledge-work-plugins | `cda82fc853026cda5cfac488ea6d931cf5c89859` | 2026-12-18 | 38,733 | Apache-2.0 at the root |
| anthropics/skills | `719bc4d770751e89b8937629f83a2f87bcdef070` | 2026-12-22 | 213,004 | No root license. Per skill: Apache-2.0 for those reviewed |
| Owl-Listener/designer-skills | `42241ae6e1f74a536a731923b4ea3ec24a3a6a43` | 2026-11-30 | 3,821 | MIT |
| Owl-Listener/designpowers | `cb00757da9d554591fa78d27aa1854d60a05c4f7` (installed copy) | 2026-06-23 | 271 | MIT |
| content-designer/ux-writing-skill | `0504514ae77b79122407e3281a1514928705a0af` | 2026-12-25 | 297 | MIT |
| richhemsley3/claude-design-skills | `1185d0d84974eaed6e927b953243c96754de02b6` | 2026-04-27 | 5 | MIT |
| garrytan/gstack | `02281892935757bbb16d7a8b1ab6a279b01f538d` | 2026-12-28 | 146,158 | MIT, but `NOTICE.md` marks some parts as derived from Apache-2.0 work |
| nextlevelbuilder/ui-ux-pro-max-skill | `336a501bafa5d34c3d91f39b45d35636d410252b` | 2026-12-27 | 174,391 | MIT, with Apache-2.0 and OFL parts |
| vercel-labs/agent-skills | `18e8440f8e9eebe072fe1617bf19af957e942a97` | 2026-12-11 | 36,465 | MIT stated in the README, no license file |
| vercel-labs/web-interface-guidelines | `434b7f91364665f2f733b310ec54809bf8f37937` | 2026-10-05 | 1,549 | MIT |
| openai/skills (deprecated) | `49f948faa9258a0c61caceaf225e179651397431` | 2026-06-23 | 30,863 | Per folder. The one we use is Apache-2.0 |
| openai/plugins | `e9ae26d8afef9899c8e7cf6b3d50b1755d337cf3` | 2026-12-23 | 13,402 | Per plugin manifest. **Discarded (D1)** |
| vuejs-ai/skills | `198f0cd8f7f9c0a3d9b566ccc16de6677519ee78` | 2026-10-23 | 3,491 | MIT |
| angular/angular | `70ea353a47673476d46724308220a7db1747e77d` | 2026-12-23 | 101,647 | MIT |
| obra/superpowers | `522986dabe61efd8bee711a6ffe30df679cf6195` | 2026-12-11 | 344,830 | MIT |
| guhcostan/product-superpowers | `9abac5e484c24651476a02beb9e1481afa60236f` | 2026-05-26 | 1 | MIT |
| figma/mcp-server-guide | `e72fb1f3551281c6e044c1fc6fcdb7e70317ff1e` | 2026-12-17 | 2,676 | Figma Developer Terms. **Discarded (D1)** |
| microsoft/playwright | `854ed017757ddb4c8f064fbc8360e1f6e2c8921e` | 2026-12-27 | 103,695 | Apache-2.0, plus `NOTICE` |
| dequelabs/axe-core | `a2d21d2becd4d3c6fe391b5b54f48b71119e744d` | 2026-12-17 | 8,093 | MPL-2.0 |
| dequelabs/axe-core-npm (`@axe-core/playwright`) | `ff3a772dac499478fb0c312c8dbeaceb3dd31562` (not reviewed at this commit) | 2026-11-24 | 751 | MPL-2.0 |
| dotnet/maui | `833ac1b95b564fd80e24646a4a7d858a7970ca08` | 2026-12-28 | 23,327 | MIT. Not used: it has only a version 11 upgrade guide for app developers |

**Sources for the native and Next.js profiles.** "Official" means published by the owner of the framework.

| Repository | Reviewed commit | Commit date | Stars | License | Origin |
|---|---|---|---|---|---|
| dotnet/skills | `33c0c744b09ba5c8c0f73b0ec12cbedbc8806412` | 2026-12-18 | 6,651 | MIT | Official |
| dotnet/maui-labs | `2b4f9b422915a1feef4db035bf4a9df82748670f` | 2026-12-25 | 253 | MIT | Official, but described as experimental and pre-release |
| vercel/next.js | `86f777b88d054365ae13fee17b63d419d8f57d8f` | 2026-12-28 | 144,155 | MIT | Official |
| flutter/agent-plugins (formerly flutter/skills) | `4525385100af3536abbe04230bcf2fea265ae56d` | 2026-12-18 | 3,283 | BSD-3-Clause | Official |
| android/skills | `c3391a1fd07434c7d4e4b34838cbca26e5f569d0` | 2026-12-24 | 11,203 | Apache-2.0 | Official |
| expo/skills | `759923e0f388dbdab41d014a47fbf87a74bf6621` | 2026-12-17 | 4,478 | MIT | Official for Expo, not for React Native itself |
| callstackincubator/agent-skills | `59e9d17446a248b21d86f078fcd0bd2d36db1ca4` | 2026-10-08 | 1,760 | MIT | Community (company) |
| twostraws/SwiftUI-Agent-Skill | `f2920b63995263f57b3e198674e89a602efba6d2` | 2026-10-26 | 6,838 | MIT | Community (personal) |
| dadederk/iOS-Accessibility-Agent-Skill | `dcc3a36ce1d0099341d545c1af4eb5a8c989bf66` | 2026-03-09 | 179 | MIT | Community (personal) |
| AvdLee/SwiftUI-Agent-Skill | `5d05fea14f6a570b347ff20326a874ed8e4e5c0b` | 2026-12-14 | 4,003 | MIT | Community (personal). Compared, not used |
| linuxdevel/Avalonia-skills | `fe2ab35273dccb7e81da0e0bb3c4cd02d0a16c84` | 2026-11-06 | 69 | MIT | Community (personal, one maintainer) |
| managedcode/dotnet-skills | `10af17a94050dc79507a291c05a993337942d16f` | 2026-12-28 | 538 | MIT | Community (company) |
| microsoft/winappCli | `6a0d8fa79f3078ba94ca1ad174d3cb62902508ad` | 2026-12-23 | 1,438 | MIT | Official Microsoft tool. Method only |
| microsoft/axe-windows | `8d461c3bbcc0b107d9254c6111d7617c56b24776` (README and metadata only) | 2026-11-05 | 161 | MIT | Official Microsoft library |
| FlaUI/FlaUI | `fd7cc64ab01908a0ae4cc7d05e704caa34f98d16` (README and metadata only) | 2026-08-13 | 3,256 | MIT | Community library |

## 2. Decisions for all 24 skills

The choices from before the build. What each skill really took is in [section 7](#7-what-was-built).

In the last column, **planned** means that a comparison (C1 to C7) was designed here, and none of them has a result. Of these, tasks and graders exist for C1 and C5, and for C8 below. Four pilot runs of C1 and C5 only tried the machinery and do not count, see the [results](../evals/results/README.md). **Exempt** means a comparison would not settle anything, for the reason given.

### UX and UI design

| Skill | Base | Supporting sources | Verdict | What we write | Paid comparison |
|---|---|---|---|---|---|
| using-ux-superpowers | None | Superpowers `using-superpowers`; Intent router's loop-back rules | Write our own | Routing table, bypass list, gates, resume logic | Exempt: our own rules, covered by code and routing tests |
| ux-brief | Intent `strategize`, trimmed | Impeccable `shape` | Adapt | Platforms, measurable success criteria, risk list, requirement IDs, import from an existing PRD | Exempt: the value is our schema and tracing |
| ux-research | cuellarfr `ux-research` | Designer Skills research sections; Anthropic `research-synthesis`; Intent `investigate` | Adapt | Four evidence classes (observed, supplied, assumed, simulated), a path for "no research supplied", source IDs | Exempt: honesty about evidence is a rule, not a quality contest |
| ux-blueprint | None | Intent `specify` screen table; richhemsley3 `ux-flow-planner` screen inventory | Write our own | Screen inventory, role matrix, dependencies, priorities, requirement-to-screen tracing | Exempt: the value is our schema and tracing |
| information-architecture | Intent `organize` | Designer Skills `navigation-patterns` and `search-ux`; cuellarfr card sorting | Adapt | Navigation by role, desktop and enterprise patterns, machine-readable sitemap | Exempt: same reason |
| user-flow-design | Intent `journey` | richhemsley3 `ux-flow-planner` output shape; cuellarfr flow vocabulary | Adapt | Flow schema, Mermaid generated from it, recovery path per failure, dead-end check | Exempt: same reason |
| interaction-design | Intent `fortify` | cuellarfr state machine and state inventory; Designer Skills `form-design`; Intent `include` for keyboard and focus | Adapt | Permission-denied and destructive-action states, focus per transition, screen-by-state matrix | **Planned (C3)**, not run |
| wireframe-design | Intent `wireframe`, without its kit | None close | Adapt the method | Small wireframe format, screen IDs, link to flows, rule that blocks styling | **Planned (C7)**, not run |
| ux-writing | content-designer `ux-writing-skill` | Intent `localize` and `articulate`; Designer Skills `localization-design` | Adapt | String catalog with IDs, plurals and variables, glossary | Exempt: checked mechanically |
| design-system | Impeccable `document` | cuellarfr `design-systems`; Anthropic `design-system` audit; Designer Skills `motion-system` | Adapt | Order of precedence for existing systems, standard token format, contrast check on pairs actually used, drift report | Exempt: precedence is policy and contrast is arithmetic |
| visual-design | Anthropic `frontend-design` | Impeccable `craft-floor`; Designer Skills `concept-selection` and `parallel-concepts` | Adapt | Several distinct directions with a recorded choice, dense product screens, existing-brand mode | **Planned (C2)**, not run |
| prototype-design | None | Intent `wireframe` prototype view; Designer Skills `parallel-concepts`; gstack `design-html` | Write our own | Provider contract, Claude Design integration, manual bridge, revisions | Exempt: the contract is ours, and C2 covers visual quality |
| ux-critique | Impeccable `critique` | Impeccable finish-reviewer agent; cuellarfr critique by fidelity; Designer Skills visual critique questions | Adapt | Finding schema with evidence, critique of wireframes and flows, check against the brief, synthesis outside the designer's context | **Planned (C1)**, not run |
| accessibility-review | cuellarfr `accessibility-audit`, corrected | Intent `include`; Vercel web interface guidelines; axe-core and Playwright accessibility snapshots, both from the project | Adapt | Status per criterion (pass, fail, manual test needed, not tested), procedures for the five WCAG 2.2 A and AA criteria axe-core has no rule for, native checks | **Planned (C4)**, not run |
| usability-testing | Intent `investigate` and `evaluate` | cuellarfr measures and templates; Designer Skills `test-scenario` | Adapt | "Simulated" label enforced by schema, separate files for real and simulated results | Exempt: honesty rule |
| design-handoff (`ux-handoff` in this plugin) | Anthropic `design-handoff` | designpowers component block; cuellarfr `design-ops` checklist | Adapt | Acceptance criteria per requirement, trace IDs, approval record, "decided" and "open" sections | Exempt: the value is our schema and tracing |
| ux-verification | Impeccable finish-reviewer and `audit`, with evidence from the project's own Playwright | Playwright `playwright-trace` and parts of `playwright-cli`; dotnet/skills `test-evidence` wording; method only from Next.js `next-dev-loop` and Microsoft `winui-ui-testing` | Adapt | Evidence format, gate evaluator, "not run" report when a tool is missing, baseline approval, comparison with the approved design, native adapters | Exempt: tools, tested on pages with planted defects |

### Frontend engineering

| Skill | Base | Supporting sources | Verdict | What we write | Paid comparison |
|---|---|---|---|---|---|
| frontend-architecture | None strong. vuejs-ai boundary planning, generalized | Angular `angular-developer` structure | Mostly our own | Detection, folder and feature boundaries, dependency rules, architecture document | Exempt: official docs and our own text, proven with compiling samples |
| component-development | Vercel `composition-patterns` | Vercel web interface guidelines; Angular `angular-aria.md` | Adapt | Component contract, state matrix, token use, proof that existing components were searched | **Planned (C6)**, not run |
| design-to-code | None | Vercel `composition-patterns` for component APIs; gstack `design-html` | Write our own | Reading Claude Design artifacts, list of mismatches with the approved design, component map, token translation, reuse of existing components, deviation log | **Planned (C5)**, not run. Our skill against no skill |
| client-state-management | vuejs-ai `state-management.md` | Vercel state rules; Angular signals files | Adapt, generalized | Server cache versus client state, optimistic updates with rollback, offline, race handling | Exempt: official docs and our own text |
| api-integration | OpenAI `security-best-practices`, condensed | Angular `http-client.md`; Vercel async and server rules | Mostly our own | Contracts, typed clients, retry and cancel policy, pagination, mocks | Exempt: same reason |
| frontend-performance | Vercel `react-best-practices`, 25 to 30 of 70 rules | vuejs-ai and Angular performance files | Adapt | Budgets, how to measure, before-and-after evidence, native platforms | **Planned (C6)**, not run |
| frontend-testing | Playwright `playwright-component-testing` | vuejs-ai and Angular testing files; android/skills `testing-setup` test matrix; Callstack `react-native-testing` | Adapt | Which test level to use when, contract tests, error and responsive matrix, native adapters, rules against weakening tests | Exempt: tools, tested on pages with planted defects |

A further comparison, **C8**, tests the whole plugin against plain Claude. If the budget is small, run C1, C5 and C8 first.

**Changes needed in the evaluation plan**

- **C5** was going to use Figma's method. Under D1 it compares our own `design-to-code` skill with no skill.
- **C4** tests Anthropic's `accessibility-review`. It should test the corrected cuellarfr version, because that is what we would ship.

### Where the research notes disagreed

Researchers picked different winners for eight skills. The competing files were compared directly, with these results.

| Skill | Options | Decision and reason |
|---|---|---|
| ux-critique | Impeccable `critique` or cuellarfr `design-critique` | **Impeccable.** It uses two isolated reviewers and forbids hiding a run that lost that isolation. cuellarfr runs in one context, and its instructions and template use different severity scales. We keep cuellarfr's table of what to critique at each stage, because Impeccable only reviews built interfaces. |
| interaction-design | Intent `fortify` or cuellarfr `interaction-design` | **Intent as the base, with cuellarfr's state model.** Intent covers partial, offline and overflow states and asks how the user recovers. cuellarfr's element table lacks partial data, but its transition model suits machine-readable output better. Intent leaves out states the design already draws. We drop that rule, because our matrix must be complete. |
| design-system | Impeccable `document` or cuellarfr `design-systems` | **Impeccable for finding the existing system, cuellarfr for describing components.** Impeccable searches the code for tokens in priority order and never silently overwrites, which fits our "existing system wins" rule. Its format has no top-level motion or breakpoint tokens and allows only eight component properties. |
| accessibility-review | cuellarfr `accessibility-audit` or Intent `include` | **cuellarfr.** It lists all nine criteria added in WCAG 2.2 at the right levels. A search of Intent's skill found no mention of the new focus, repeated-entry, login or consistent-help criteria. Intent's screen reader and keyboard sections are stronger, so we use those. |
| usability-testing | Intent `investigate` or cuellarfr `ux-research` | **Intent.** Together, `investigate` and `evaluate` cover test plans and a step-by-step cognitive walkthrough. A search of cuellarfr's skill found no walkthrough method. cuellarfr supplies measures and templates. |
| user-flow-design | Intent `journey` or richhemsley3 `ux-flow-planner` | **Intent for method, richhemsley3 for output shape.** Intent has the deeper method but draws HTML diagrams. The smaller skill already produces Mermaid and a screen table. |
| ux-writing | content-designer `ux-writing-skill` or Intent `articulate` | **content-designer.** Its main file is about a quarter of the size and loads detail only when needed. Localization comes from Intent `localize` and Designer Skills. |
| visual-design | Anthropic `frontend-design` or Impeccable `new-work` | **Anthropic, until C2 is run.** It works on its own, while `new-work` depends on Impeccable's program for key steps. We take Impeccable's checklist and its rule to inherit an established look. |

### Verification tools

| Tool | Verdict | How we use it |
|---|---|---|
| Playwright test runner | Project dependency | Main source of web evidence. The gate reads the JSON report, not the exit code, because a skipped test still exits with 0 |
| Playwright skills | Adapt | `playwright-component-testing`, `playwright-trace` and parts of `playwright-cli`. Remove the global `@latest` installs and use the project's own copy |
| Playwright healer agent | Reject | It may mark a failing test as skipped and change expected values until tests pass |
| axe-core, through `@axe-core/playwright` | Project dependency | Web accessibility evidence only. It cannot read native apps |
| Anthropic `webapp-testing` | Method only | "Look first, then act". Its server script can hang or leave a server running, and it produces no report. Playwright's `webServer` setting replaces it |
| Axe.Windows and FlaUI | Project dependency | WPF accessibility scans and UI tests, only on Windows with a live window |

**Rules these tools force on us**

- **Missing tool:** report the check as "not run" and block the gate. Never install anything and never count it as a pass.
- **Visual comparison:** Playwright compares the app with its own earlier screenshot, not with the design. A baseline counts only if someone approved it against the design. Always run with `--update-snapshots=none`.
- **axe-core tags:** use `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`. Its only WCAG 2.2 rule (target size, 2.5.8) is off by default and runs only when its tag is requested.
- **axe-core gaps:** no rule covers 2.4.11, 2.5.7, 3.2.6, 3.3.7 or 3.3.8. These need scripted or manual checks.
- **axe-core "incomplete" results:** never a pass. Each one becomes a manual review item.

### Technology profiles

| Profile | Base | Origin of the base | Supporting sources | Verdict | What we write |
|---|---|---|---|---|---|
| React | Vercel `react-best-practices` subset and `composition-patterns` | Vercel, not the React team. **Check against react.dev** | OpenAI React security rules | Adapt | Detection, tokens, accessibility, testing |
| Next.js | The docs shipped inside the project (`node_modules/next/dist/docs/`) and `next-bundle-optimizer` | Official | Vercel server, async and bundle rules; OpenAI Next.js security rules; the four checks from `next-dev-loop`, method only | Adapt | Detection, version checks, server and client boundaries, caching, commands |
| Angular | Angular `angular-developer`, used directly if installed | Official | Angular CLI's own local MCP server, read-only | Adapt | Tokens, budgets, accessibility tests |
| Vue | vuejs-ai skills | Community. **Check every rule against vuejs.org** | OpenAI Vue security rules | Adapt | Tokens, accessibility, data fetching |
| .NET MAUI | dotnet/skills MAUI skills and dotnet/maui-labs | Official. maui-labs is experimental | None needed | Adapt | Detection, version matrix, device UI tests, token translation, accessibility checks |
| WPF | None. **No official WPF app skill was found** | Not applicable | managedcode `wpf` and `winui-ui-testing` evidence format, both method only; Axe.Windows and FlaUI as test libraries | Write our own | The whole profile, from Microsoft's WPF docs |
| Avalonia | linuxdevel `avalonia-*` skills. **No official Avalonia app skill was found** | Community, one maintainer. **Check every fact against docs.avaloniaui.net** | None | Adapt, facts only | Most of the profile, including headless tests |
| React Native | `expo-design-system` and `expo-native-ui` | Official for Expo only | Callstack `react-native-testing` and parts of `react-native-best-practices` | Adapt | Projects without Expo, accessibility, local end-to-end tests, state management |
| Flutter | flutter/agent-plugins widget test, integration test and layout skills | Official | None needed | Adapt | Accessibility, golden tests, theme tokens, state management |
| SwiftUI | twostraws `swiftui-pro`. **No official Apple SwiftUI skill was found** | Community (personal). **Check against Apple's docs** | dadederk `ios-accessibility`, facts only | Adapt | Detection, build and test commands, accessibility audits, "not run" away from macOS |
| Jetpack Compose | android/skills `testing-setup` and `adaptive` | Official | `jetpack-compose-performance` and `edge-to-edge`, facts only | Adapt | State, theming and accessibility. Google leaves the basics out on purpose |

"Not found" means our search found none. It does not prove that none exists.

**What to change when adapting these**

- **android `testing-setup`:** remove the libraries it installs by default and the questions it asks.
- **expo skills:** replace `npx --yes @expo/agent-cli@latest` with the project's own `expo`. Remove the feedback sections and the EAS build step.
- **Flutter:** remove the Firebase Test Lab step. Check the project's version first, because the examples use the newer Material package.
- **maui-labs:** remove the references to DevFlow.
- **Callstack `react-native-best-practices`:** keep only what works without `agent-device`, and remove the App Store Connect and Emerge sections.
- **linuxdevel:** remove the Context7 lookup and the `curl | bash` installer. Its keyboard navigation table looks doubtful.

## 3. Candidate scores

Serious candidates only, with the chosen base first where there is one. Sources discarded under D1 are not listed.

### Skills

#### 1. using-ux-superpowers

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Superpowers: `skills/using-superpowers/SKILL.md` | 4 | 344,830 | 5 | 5 | 5 | 5 | 5 | 4 | 5 | 3 | Method only |
| Intent: `skills/intent/SKILL.md` | 3 | 328 | 4 | 4 | 5 | 5 | 5 | 2 | 1 | 2 | Method only |

#### 2. ux-brief

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Intent: `skills/strategize/SKILL.md` | 3 | 328 | 4 | 4 | 5 | 5 | 5 | 2 | 2 | 3 | Adapt, trimmed |
| Impeccable: `plugin/skills/impeccable/reference/shape.md` | 3 | 132,004 | 5 | 4 | 4 | 5 | 5 | 3 | 4 | 3 | Method only |

#### 3. ux-research

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| cuellarfr: `skills/ux-research/SKILL.md` | 4 | 183 | 4 | 4 | 5 | 4 | 5 | 2 | 2 | 4 | Adapt |
| Designer Skills: `design-research/skills/qual-quant-triangulation/SKILL.md` | 3 | 3,821 | 4 | 5 | 5 | 5 | 5 | 4 | 4 | 3 | Adapt |
| Designer Skills: `design-research/skills/survey-design/SKILL.md` | 4 | 3,821 | 4 | 4 | 5 | 5 | 5 | 3 | 3 | 3 | Adapt |
| Anthropic design plugin: `design/skills/research-synthesis/SKILL.md` | 3 | 38,733 | 4 | 4 | 5 | 4 | 4 | 3 | 5 | 4 | Adapt |
| Intent: `skills/investigate/SKILL.md` | 4 | 328 | 4 | 5 | 5 | 5 | 5 | 3 | 2 | 4 | Adapt |
| Anthropic design plugin: `design/skills/user-research/SKILL.md` | 1 | 38,733 | 4 | 2 | 5 | 5 | 4 | 2 | 5 | 1 | Method only |

#### 4. ux-blueprint

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Intent: `skills/specify/SKILL.md` | 3 | 328 | 4 | 4 | 5 | 5 | 5 | 4 | 4 | 4 | Method only |
| richhemsley3: `skills/ux-flow-planner/SKILL.md` | 4 | 5 | 1 | 4 | 4 | 5 | 4 | 4 | 5 | 4 | Adapt output shape only |
| Intent: `skills/blueprint/SKILL.md` | 2 | 328 | 4 | 4 | 5 | 5 | 5 | 3 | 2 | 3 | Method only |
| Designer Skills: `ux-strategy/skills/service-blueprint/SKILL.md` | 2 | 3,821 | 4 | 4 | 5 | 5 | 5 | 3 | 3 | 3 | Method only |

#### 5. information-architecture

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Intent: `skills/organize/SKILL.md` | 4 | 328 | 4 | 5 | 5 | 5 | 5 | 3 | 2 | 4 | Adapt |
| Designer Skills: `interaction-design/skills/navigation-patterns/SKILL.md` | 4 | 3,821 | 4 | 4 | 5 | 5 | 5 | 3 | 4 | 3 | Adapt |
| Designer Skills: `interaction-design/skills/search-ux/SKILL.md` | 4 | 3,821 | 4 | 4 | 5 | 5 | 5 | 3 | 4 | 3 | Adapt |
| richhemsley3: `skills/information-architect/SKILL.md` | 3 | 5 | 1 | 3 | 4 | 5 | 4 | 3 | 5 | 4 | Method only |
| Designer Skills: `ux-strategy/skills/information-architecture/SKILL.md` | 4 | 3,821 | 4 | 3 | 5 | 5 | 5 | 3 | 4 | 3 | Method only |

#### 6. user-flow-design

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Intent: `skills/journey/SKILL.md` | 4 | 328 | 4 | 4 | 5 | 5 | 5 | 2 | 2 | 3 | Adapt |
| richhemsley3: `skills/ux-flow-planner/SKILL.md` | 4 | 5 | 1 | 4 | 4 | 5 | 4 | 4 | 5 | 4 | Adapt output shape only |
| cuellarfr: `skills/journey-mapping/SKILL.md` | 3 | 183 | 4 | 4 | 5 | 5 | 5 | 3 | 2 | 3 | Method only |
| Designer Skills: `prototyping-testing/skills/user-flow-diagram/SKILL.md` | 3 | 3,821 | 4 | 3 | 5 | 5 | 5 | 3 | 4 | 2 | Method only |

#### 7. interaction-design

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Intent: `skills/fortify/SKILL.md` | 4 | 328 | 4 | 5 | 5 | 5 | 5 | 4 | 3 | 4 | Adapt |
| cuellarfr: `skills/interaction-design/SKILL.md` | 5 | 183 | 4 | 4 | 5 | 5 | 5 | 4 | 3 | 4 | Adapt |
| Intent: `skills/include/SKILL.md` | 4 | 328 | 4 | 4 | 5 | 5 | 5 | 4 | 2 | 4 | Adapt parts |
| Designer Skills: `interaction-design/skills/form-design/SKILL.md` | 4 | 3,821 | 4 | 4 | 5 | 5 | 5 | 3 | 4 | 3 | Adapt |
| Impeccable: `plugin/skills/impeccable/reference/harden.md` | 3 | 132,004 | 5 | 4 | 4 | 5 | 5 | 3 | 4 | 3 | Method only |
| Designer Skills: `interaction-design/skills/state-machine/SKILL.md` | 3 | 3,821 | 4 | 4 | 5 | 5 | 5 | 3 | 5 | 2 | Method only |

#### 8. wireframe-design

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Intent: `skills/wireframe/SKILL.md` | 5 | 328 | 4 | 5 | 5 | 5 | 5 | 2 | 1 | 5 | Adapt the method, not the kit |
| richhemsley3: `skills/wireframe-agent/SKILL.md` | 3 | 5 | 1 | 3 | 4 | 5 | 4 | 3 | 4 | 3 | Method only |
| Designer Skills: `prototyping-testing/skills/wireframe-spec/SKILL.md` | 3 | 3,821 | 4 | 3 | 5 | 5 | 5 | 3 | 5 | 2 | Method only |

#### 9. ux-writing

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ux-writing-skill: `SKILL.md` | n/s | 297 | n/s | n/s | n/s | n/s | n/s | n/s | n/s | n/s | Adapt |
| Intent: `skills/localize/SKILL.md` | 4 | 328 | 4 | 4 | 5 | 5 | 5 | 4 | 3 | 3 | Adapt parts |
| Designer Skills: `design-systems/skills/localization-design/SKILL.md` | 4 | 3,821 | 4 | 4 | 5 | 5 | 5 | 3 | 4 | 3 | Adapt, with corrections |
| Intent: `skills/articulate/SKILL.md` | 4 | 328 | 4 | 4 | 5 | 5 | 5 | 3 | 2 | 4 | Adapt parts |
| Impeccable: `plugin/skills/impeccable/reference/clarify.md` | 3 | 132,004 | 5 | 4 | 4 | 5 | 5 | 3 | 4 | 3 | Method only |
| Anthropic design plugin: `design/skills/ux-copy/SKILL.md` | 2 | 38,733 | 4 | 3 | 5 | 5 | 4 | 4 | 5 | 3 | Method only |
| cuellarfr: `skills/ux-writing/SKILL.md` | 3 | 183 | 4 | 3 | 2 | 5 | 5 | 4 | 3 | 3 | Use the original instead |
| Designer Skills: `designer-toolkit/skills/ux-writing/SKILL.md` | 3 | 3,821 | 4 | 3 | 5 | 5 | 5 | 3 | 4 | 2 | Method only |

#### 10. design-system

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Impeccable: `plugin/skills/impeccable/reference/document.md` | 4 | 132,004 | 5 | 5 | 4 | 5 | 5 | 3 | 3 | 5 | Adapt |
| cuellarfr: `skills/design-systems/SKILL.md` | 4 | 183 | 4 | 4 | 5 | 5 | 5 | 3 | 3 | 4 | Adapt |
| Anthropic design plugin: `design/skills/design-system/SKILL.md` | 3 | 38,733 | 4 | 3 | 5 | 5 | 4 | 3 | 5 | 4 | Adapt parts |
| Designer Skills: `design-systems/skills/motion-system/SKILL.md` | 4 | 3,821 | 4 | 4 | 5 | 5 | 5 | 4 | 4 | 4 | Adapt |
| gstack: `design-consultation/SKILL.md` | 4 | 146,158 | 5 | 4 | 2 | 2 | 3 | 1 | 1 | 4 | Method only |
| UI/UX Pro Max: `.claude/skills/ui-ux-pro-max/SKILL.md` | 3 | 174,391 | 5 | 2 | 4 | 4 | 4 | 5 | 3 | 4 | Reject (`--design-system` generator) |

#### 11. visual-design

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Anthropic skills: `skills/frontend-design/SKILL.md` | 4 | 213,004 | 5 | 5 | 4 | 5 | 5 | 4 | 4 | 2 | Adapt |
| Impeccable: `plugin/skills/impeccable/reference/new-work.md` | 4 | 132,004 | 5 | 5 | 4 | 5 | 5 | 3 | 3 | 3 | Adapt parts (scored with `craft-floor.md`) |
| Designer Skills: `prototyping-testing/skills/concept-selection/SKILL.md` | 3 | 3,821 | 4 | 5 | 5 | 5 | 5 | 4 | 4 | 4 | Adapt |
| Designer Skills: `prototyping-testing/skills/parallel-concepts/SKILL.md` | 3 | 3,821 | 4 | 5 | 5 | 5 | 5 | 4 | 4 | 3 | Adapt |
| gstack: `design-consultation/SKILL.md` | 4 | 146,158 | 5 | 4 | 2 | 2 | 3 | 1 | 1 | 4 | Method only |

#### 12. prototype-design

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Intent: `skills/wireframe/SKILL.md` | 5 | 328 | 4 | 5 | 5 | 5 | 5 | 2 | 1 | 5 | Adapt the method, not the kit |
| Designer Skills: `prototyping-testing/skills/parallel-concepts/SKILL.md` | 3 | 3,821 | 4 | 5 | 5 | 5 | 5 | 4 | 4 | 3 | Adapt |
| gstack: `design-html/SKILL.md` | 3 | 146,158 | 5 | 4 | 4 | 3 | 3 | 4 | 5 | 3 | Method only |

#### 13. ux-critique

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Impeccable: `plugin/skills/impeccable/reference/critique.md` | 4 | 132,004 | 5 | 5 | 4 | 4 | 5 | 4 | 2 | 4 | Adapt |
| Impeccable: `plugin/agents/impeccable-finish-reviewer.md` | 4 | 132,004 | 5 | 5 | 4 | 4 | 5 | 5 | 4 | 5 | Adapt the pattern |
| cuellarfr: `skills/design-critique/SKILL.md` | 4 | 183 | 4 | 4 | 5 | 5 | 5 | 3 | 2 | 4 | Adapt parts |
| Designer Skills: `visual-critique/skills/critique-affordance/SKILL.md` | 4 | 3,821 | 4 | 4 | 5 | 5 | 5 | 4 | 3 | 3 | Adapt, five skills merged |
| Anthropic design plugin: `design/skills/design-critique/SKILL.md` | 3 | 38,733 | 4 | 3 | 5 | 5 | 3 | 3 | 5 | 3 | Method only |
| Intent: `skills/evaluate/SKILL.md` | 3 | 328 | 4 | 4 | 5 | 5 | 5 | 4 | 2 | 3 | Adapt |
| gstack: `plan-design-review/SKILL.md` | 3 | 146,158 | 5 | 4 | 3 | 2 | 3 | 1 | 1 | 3 | Method only |

#### 14. accessibility-review

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| cuellarfr: `skills/accessibility-audit/SKILL.md` | 4 | 183 | 4 | 4 | 5 | 5 | 5 | 3 | 3 | 4 | Adapt, with corrections |
| Intent: `skills/include/SKILL.md` | 4 | 328 | 4 | 4 | 5 | 5 | 5 | 4 | 2 | 4 | Adapt parts |
| Vercel: `skills/web-design-guidelines/SKILL.md` | 3 | 36,465 | 4 | 3 | 3 | 5 | 5 | 4 | 5 | 3 | Adapt from web-interface-guidelines |
| axe-core: `lib/rules/target-size.json` | 3 | 8,093 | 5 | 5 | 4 | 5 | 4 | 5 | 5 | 5 | Project dependency (whole library) |
| Impeccable: `plugin/skills/impeccable/reference/audit.md` | 4 | 132,004 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | Adapt |
| Anthropic design plugin: `design/skills/accessibility-review/SKILL.md` | 2 | 38,733 | 4 | 2 | 5 | 5 | 3 | 3 | 5 | 4 | Report tables only |
| Designer Skills: `prototyping-testing/skills/accessibility-test-plan/SKILL.md` | 3 | 3,821 | 4 | 3 | 5 | 5 | 5 | 3 | 5 | 3 | Method only |

#### 15. usability-testing

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Intent: `skills/investigate/SKILL.md` | 4 | 328 | 4 | 5 | 5 | 5 | 5 | 3 | 2 | 4 | Adapt |
| Intent: `skills/evaluate/SKILL.md` | 3 | 328 | 4 | 4 | 5 | 5 | 5 | 4 | 2 | 3 | Adapt |
| cuellarfr: `skills/ux-research/SKILL.md` | 4 | 183 | 4 | 4 | 5 | 4 | 5 | 2 | 2 | 4 | Adapt |
| Designer Skills: `prototyping-testing/skills/test-scenario/SKILL.md` | 3 | 3,821 | 4 | 3 | 5 | 5 | 5 | 3 | 5 | 3 | Method only |

#### 16. design-handoff

Called `ux-handoff` in this plugin.

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Anthropic design plugin: `design/skills/design-handoff/SKILL.md` | 4 | 38,733 | 4 | 4 | 5 | 5 | 3 | 4 | 5 | 4 | Adapt |
| designpowers: `skills/design-handoff/SKILL.md` | n/s | 271 | n/s | n/s | n/s | n/s | n/s | n/s | n/s | n/s | Adapt the component block |
| cuellarfr: `skills/design-ops/SKILL.md` | 4 | 183 | 4 | 4 | 5 | 5 | 5 | 3 | 3 | 4 | Adapt parts |
| Product Superpowers: `skills/design-handoff/SKILL.md` | 3 | 1 | 1 | 3 | 4 | 5 | 4 | 2 | 4 | 1 | Method only |
| Designer Skills: `design-ops/skills/handoff-spec/SKILL.md` | 3 | 3,821 | 4 | 3 | 5 | 5 | 5 | 3 | 5 | 2 | Method only |

#### 17. ux-verification

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Impeccable: `plugin/agents/impeccable-finish-reviewer.md` | 4 | 132,004 | 5 | 5 | 4 | 4 | 5 | 5 | 4 | 5 | Adapt the pattern |
| Impeccable: `plugin/skills/impeccable/reference/audit.md` | 4 | 132,004 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | Adapt |
| Playwright: `packages/playwright-core/src/tools/skills/playwright-trace/SKILL.md` | 3 | 103,695 | 5 | 4 | 5 | 4 | 5 | 4 | 5 | 4 | Adapt |
| Playwright: `packages/playwright-core/src/tools/skills/playwright-cli/SKILL.md` | 4 | 103,695 | 5 | 4 | 5 | 3 | 5 | 3 | 3 | 3 | Adapt parts |
| dotnet/skills: `plugins/dotnet-test/skills/test-evidence/SKILL.md` | n/s | 6,651 | n/s | n/s | n/s | n/s | n/s | n/s | n/s | n/s | Adapt its wording |
| Next.js: `skills/next-dev-loop/SKILL.md` | 4 | 144,155 | 5 | 5 | 5 | 3 | 5 | 3 | 4 | 4 | Method only |
| winappCli: `plugins/winui/agent-plugin/skills/winui-ui-testing/SKILL.md` | 4 | 1,438 | 5 | 5 | 5 | 3 | 5 | 4 | 3 | 5 | Method only |
| gstack: `design-html/SKILL.md` | 3 | 146,158 | 5 | 4 | 4 | 3 | 3 | 4 | 5 | 3 | Method only |

#### 18. frontend-architecture

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| vuejs-ai: `skills/vue-best-practices/SKILL.md` | 4 | 3,491 | 4 | 5 | 5 | 5 | 5 | 5 | 3 | 3 | Adapt |
| Angular: `skills/dev-skills/angular-developer/SKILL.md` | 4 | 101,647 | 5 | 5 | 5 | 5 | 5 | 5 | 4 | 3 | Adapt parts, or delegate if installed |

#### 19. component-development

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Vercel: `skills/composition-patterns/SKILL.md` | 3 | 36,465 | 3 | 4 | 4 | 5 | 5 | 4 | 5 | 2 | Adapt |
| Vercel: `skills/web-design-guidelines/SKILL.md` | 3 | 36,465 | 4 | 3 | 3 | 5 | 5 | 4 | 5 | 3 | Adapt from web-interface-guidelines |
| Angular: `skills/dev-skills/angular-developer/SKILL.md` | 4 | 101,647 | 5 | 5 | 5 | 5 | 5 | 5 | 4 | 3 | Adapt parts, or delegate if installed |

#### 20. design-to-code

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Vercel: `skills/composition-patterns/SKILL.md` | 3 | 36,465 | 3 | 4 | 4 | 5 | 5 | 4 | 5 | 2 | Adapt |
| gstack: `design-html/SKILL.md` | 3 | 146,158 | 5 | 4 | 4 | 3 | 3 | 4 | 5 | 3 | Method only |

#### 21. client-state-management

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| vuejs-ai: `skills/vue-best-practices/SKILL.md` | 4 | 3,491 | 4 | 5 | 5 | 5 | 5 | 5 | 3 | 3 | Adapt |
| Vercel: `skills/react-best-practices/SKILL.md` | 3 | 36,465 | 4 | 3 | 4 | 4 | 5 | 4 | 3 | 2 | Adapt 25-30 rules |
| Angular: `skills/dev-skills/angular-developer/SKILL.md` | 4 | 101,647 | 5 | 5 | 5 | 5 | 5 | 5 | 4 | 3 | Adapt parts, or delegate if installed |

#### 22. api-integration

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| OpenAI skills: `skills/.curated/security-best-practices/SKILL.md` | 3 | 30,863 | 1 | 5 | 5 | 5 | 4 | 3 | 2 | 4 | Adapt, condensed |
| Angular: `skills/dev-skills/angular-developer/SKILL.md` | 4 | 101,647 | 5 | 5 | 5 | 5 | 5 | 5 | 4 | 3 | Adapt parts, or delegate if installed |
| Vercel: `skills/react-best-practices/SKILL.md` | 3 | 36,465 | 4 | 3 | 4 | 4 | 5 | 4 | 3 | 2 | Adapt 25-30 rules |

#### 23. frontend-performance

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Vercel: `skills/react-best-practices/SKILL.md` | 3 | 36,465 | 4 | 3 | 4 | 4 | 5 | 4 | 3 | 2 | Adapt 25-30 rules |
| vuejs-ai: `skills/vue-best-practices/SKILL.md` | 4 | 3,491 | 4 | 5 | 5 | 5 | 5 | 5 | 3 | 3 | Adapt |
| Angular: `skills/dev-skills/angular-developer/SKILL.md` | 4 | 101,647 | 5 | 5 | 5 | 5 | 5 | 5 | 4 | 3 | Adapt parts, or delegate if installed |

#### 24. frontend-testing

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Playwright: `packages/playwright-core/src/tools/skills/playwright-component-testing/SKILL.md` | 4 | 103,695 | 5 | 4 | 5 | 4 | 5 | 4 | 3 | 4 | Adapt |
| vuejs-ai: `skills/vue-testing-best-practices/SKILL.md` | 3 | 3,491 | 2 | 4 | 5 | 5 | 5 | 5 | 5 | 2 | Adapt parts |
| Angular: `skills/dev-skills/angular-developer/SKILL.md` | 4 | 101,647 | 5 | 5 | 5 | 5 | 5 | 5 | 4 | 3 | Adapt parts, or delegate if installed |
| Android: `testing/testing-setup/SKILL.md` | 4 | 11,203 | 5 | 5 | 5 | 3 | 4 | 2 | 3 | 4 | Adapt |
| Callstack: `plugins/vendored/.agents/skills/react-native-testing/SKILL.md` | 4 | 1,760 | 4 | 4 | 4 | 5 | 5 | 4 | 3 | 3 | Adapt |
| Anthropic skills: `skills/webapp-testing/SKILL.md` | 2 | 213,004 | 3 | 2 | 4 | 2 | 4 | 3 | 5 | 1 | Method only |

### Verification tools and profiles

#### Verification tools

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Playwright: `packages/playwright-core/src/tools/skills/playwright-component-testing/SKILL.md` | 4 | 103,695 | 5 | 4 | 5 | 4 | 5 | 4 | 3 | 4 | Adapt |
| Playwright: `packages/playwright-core/src/tools/skills/playwright-trace/SKILL.md` | 3 | 103,695 | 5 | 4 | 5 | 4 | 5 | 4 | 5 | 4 | Adapt |
| Playwright: `packages/playwright-core/src/tools/skills/playwright-cli/SKILL.md` | 4 | 103,695 | 5 | 4 | 5 | 3 | 5 | 3 | 3 | 3 | Adapt parts |
| Playwright: `packages/playwright/src/agents/playwright-test-healer.agent.md` | 2 | 103,695 | 5 | 1 | 5 | 2 | 5 | 2 | 4 | 2 | Reject |
| axe-core: `lib/rules/target-size.json` | 3 | 8,093 | 5 | 5 | 4 | 5 | 4 | 5 | 5 | 5 | Project dependency (whole library) |
| Anthropic skills: `skills/webapp-testing/SKILL.md` | 2 | 213,004 | 3 | 2 | 4 | 2 | 4 | 3 | 5 | 1 | Method only |

#### React

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Vercel: `skills/react-best-practices/SKILL.md` | 3 | 36,465 | 4 | 3 | 4 | 4 | 5 | 4 | 3 | 2 | Adapt 25-30 rules |
| Vercel: `skills/composition-patterns/SKILL.md` | 3 | 36,465 | 3 | 4 | 4 | 5 | 5 | 4 | 5 | 2 | Adapt |

#### Next.js

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Next.js: `skills/next-bundle-optimizer/SKILL.md` | 2 | 144,155 | 5 | 5 | 5 | 4 | 5 | 4 | 3 | 5 | Adapt |
| Next.js: `skills/next-dev-loop/SKILL.md` | 4 | 144,155 | 5 | 5 | 5 | 3 | 5 | 3 | 4 | 4 | Method only |
| Vercel: `skills/react-best-practices/SKILL.md` | 3 | 36,465 | 4 | 3 | 4 | 4 | 5 | 4 | 3 | 2 | Adapt 25-30 rules |

#### Angular

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Angular: `skills/dev-skills/angular-developer/SKILL.md` | 4 | 101,647 | 5 | 5 | 5 | 5 | 5 | 5 | 4 | 3 | Adapt parts, or delegate if installed |

#### Vue

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| vuejs-ai: `skills/vue-best-practices/SKILL.md` | 4 | 3,491 | 4 | 5 | 5 | 5 | 5 | 5 | 3 | 3 | Adapt |
| vuejs-ai: `skills/vue-testing-best-practices/SKILL.md` | 3 | 3,491 | 2 | 4 | 5 | 5 | 5 | 5 | 5 | 2 | Adapt parts |

#### .NET MAUI

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dotnet/skills: `plugins/dotnet-maui/skills/maui-theming/SKILL.md` | 3 | 6,651 | 5 | 5 | 5 | 5 | 5 | 4 | 3 | 4 | Adapt, five skills |
| maui-labs: `plugins/dotnet-maui/skills/maui-accessibility/SKILL.md` | 4 | 253 | 4 | 4 | 5 | 4 | 5 | 4 | 5 | 3 | Adapt, eight skills |

#### WPF

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| winappCli: `plugins/winui/agent-plugin/skills/winui-ui-testing/SKILL.md` | 4 | 1,438 | 5 | 5 | 5 | 3 | 5 | 4 | 3 | 5 | Method only |
| managedcode: `catalog/Frameworks/WPF/skills/wpf/SKILL.md` | 3 | 538 | 4 | 3 | 5 | 4 | 4 | 4 | 3 | 3 | Method only |

#### Avalonia

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| linuxdevel: `skills/avalonia/avalonia-testing/SKILL.md` | 5 | 69 | 3 | 4 | 5 | 3 | 5 | 4 | 3 | 3 | Adapt facts, whole pack |

#### React Native

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Expo: `plugins/expo/skills/expo-design-system/SKILL.md` | 4 | 4,478 | 5 | 5 | 5 | 3 | 5 | 4 | 3 | 5 | Adapt |
| Expo: `plugins/expo/skills/expo-native-ui/SKILL.md` | 3 | 4,478 | 5 | 4 | 5 | 2 | 5 | 3 | 3 | 3 | Adapt |
| Callstack: `plugins/vendored/.agents/skills/react-native-testing/SKILL.md` | 4 | 1,760 | 4 | 4 | 4 | 5 | 5 | 4 | 3 | 3 | Adapt |
| Callstack: `skills/react-native-best-practices/SKILL.md` | 2 | 1,760 | 4 | 5 | 5 | 4 | 5 | 4 | 2 | 4 | Adapt parts, performance only |

#### Flutter

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Flutter: `skills/flutter-add-widget-test/SKILL.md` | 3 | 3,283 | 5 | 3 | 5 | 4 | 5 | 4 | 5 | 3 | Adapt, four skills |

#### SwiftUI

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| twostraws: `swiftui-pro/SKILL.md` | 4 | 6,838 | 4 | 4 | 5 | 5 | 5 | 4 | 4 | 5 | Adapt |
| dadederk: `ios-accessibility/SKILL.md` | 4 | 179 | 2 | 4 | 5 | 5 | 4 | 3 | 2 | 3 | Adapt facts |
| AvdLee: `skills/swiftui-expert-skill/SKILL.md` | 4 | 4,003 | 4 | 4 | 5 | 3 | 4 | 3 | 1 | 4 | Not used: too long |

#### Jetpack Compose

| Source | 1 Cov | 2 Stars | 3 Maint | 4 Method | 5 Lic | 6 Sec | 7 CC | 8 Auto | 9 Tokens | 10 Output | Use |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Android: `testing/testing-setup/SKILL.md` | 4 | 11,203 | 5 | 5 | 5 | 3 | 4 | 2 | 3 | 4 | Adapt |
| Android: `jetpack-compose/adaptive/SKILL.md` | 3 | 11,203 | 5 | 4 | 5 | 4 | 4 | 4 | 2 | 4 | Adapt |

**Notes on the scores**

- `ux-writing-skill` and the designpowers handoff were not scored, so they show `n/s`. `ux-writing-skill` was only partly read. **Read it in full before adapting it.**
- The Designer Skills critique row covers five similar skills that share one score.
- Vercel's `web-design-guidelines` was scored as a skill. We would take its rules from `web-interface-guidelines`.
- The `design-to-code` rows were scored for other targets, so their coverage scores say little about that skill.
- In the last tables, one row can cover several skills from the same repository. The path shown is one of them.
- Two researchers scored `webapp-testing`. The table shows the later score, from the review of verification tools.
- Most profile skills were read in part, or scanned for outside services. **Read each one in full before adapting it.**

## 4. Rejected or restricted sources

### Discarded because they need a third-party system

[Decision D1](../spec/decisions.md) discards every upstream skill that needs an external product, account, paid license, API key or hosted service. Discarded skills are not used as method references either.

| Discarded | What it needs |
|---|---|
| All skills in figma/mcp-server-guide, including `figma-design-to-code`, `figma-swiftui`, `figma-code-connect` and `figma-generate-library` | Figma, and Figma's own terms |
| All OpenAI Figma skills, including `figma-implement-design` and `figma-create-design-system-rules` | Figma, and Figma's own terms |
| OpenAI `playwright-interactive` | A tool that exists only in OpenAI's Codex (`js_repl`). Its checklists are dropped too |
| OpenAI `frontend-testing-debugging` | It uses OpenAI's Browser plugin first, and plain Playwright only when that plugin is absent |
| Expo `eas-*` skills, `expo-overview`, `expo-dev-client`, `expo-app-clip`, `expo-examples` | An Expo account and hosted builds, an Apple Developer membership, or hosted products such as Stripe |
| dotnet/maui-labs `maui-auth-secure-storage` and `maui-notifications-deep-links` | An identity provider, or push services such as Firebase |
| android/skills `phone-number-verification`, `verified-email`, `restore-credentials`, `engage-sdk-integration`, `play-billing-library-version-upgrade`, `play-policy-insights`, `ios-to-android` | Firebase, identity providers, Google Play services or a store account |
| dotnet/skills `syncfusion-blazor-toolkit-install` and `use-igniteui-blazor` | Third-party vendor components |
| gstack `design-shotgun` | Built around paid AI images. It has an HTML fallback, but Designer Skills `parallel-concepts` covers the same idea |

**Parts left out of sources we keep.** These sources work without the parts listed.

| Source | Left out |
|---|---|
| Anthropic design plugin | `.mcp.json`, `CONNECTORS.md` and every "If Connectors Available" section (Slack, Figma, Linear, Asana, Atlassian, Notion, Intercom, Google Calendar, Gmail) |
| `ux-writing-skill` | `docs/figma-integration.md` |
| Intent `organize`, `journey` and `wireframe` | The Figma and pencil.dev output modes. HTML output stays |
| Intent `investigate` | Its suggestions of hosted testing services (UserTesting, Maze, Lookback) |
| cuellarfr | Advice that relies on Figma, Tokens Studio, Stark or Chromatic |
| gstack `design-consultation` and `plan-design-review` | AI mockups and the second opinion from Codex |
| Expo, Flutter, Callstack and linuxdevel skills | See "What to change when adapting these" in section 2 |
| Impeccable `new-work` | Image generation |

**Not affected:** Claude Design, which the spec makes the preferred provider; free local tools that are project packages, such as Playwright and axe-core; and platform SDKs such as Xcode.

### Not used because they are a separate vendor download

These tools are free, but each is an extra download. We do not use them, not even as an option. Playwright and the platform SDK tools cover the need.

| Tool | Skills affected | What we keep |
|---|---|---|
| `winapp` CLI (Microsoft) | `winui-ui-testing`, `winapp-ui-automation` | The evidence format and the rule that an empty inspection is not a pass |
| `agent-browser` (Vercel) | `next-dev-loop` | Its four checks: compiles, runs without errors, behaves as intended, correct at React level |
| `android` CLI (Google) | `android-cli` | Nothing. `testing-setup` does not depend on it |
| `maui` CLI for DevFlow | `maui-devflow-debug`, `devflow-automation`, `devflow-connect` | Nothing |
| `agent-device` (Callstack) | `agent-device`, `dogfood` | Nothing |
| Impeccable `detect` command | `critique`, `audit` | The review method. The mechanical scan is replaced by axe-core and our own checks |

The first three were named in the decision. The last three are the same kind of tool, so the rule is applied to them too.

### Rejected for other reasons

| Source | Decision | Reason |
|---|---|---|
| UI/UX Pro Max styles, palettes, fonts and generator | Reject | Pushes the generic look our spec rules out, has thin sourcing, and does not check for an existing design system |
| gstack startup scripts and setup | Reject | Telemetry, writes to the home folder, changes to user settings |
| gstack `/qa` and `/design-review` | Not available | Removed by gstack after its own tests showed no benefit |
| Impeccable launcher, hooks and live tools | Reject | The launcher can download a program |
| Playwright healer agent | Reject | It can skip failing tests or change what they expect, so its results are not evidence |
| 11 of 18 richhemsley3 skills | Reject | Mostly leftovers from one company's internal system. `design-pipeline` can produce research with no source |
| cuellarfr `design-elevation` | Reject | Overrides existing designs and carries third-party license risk |
| Anthropic `web-artifacts-builder`, `theme-factory`, `canvas-design`, `brand-guidelines` | Reject | Wrong purpose. The first also runs unpinned global installs |
| Vercel `writing-guidelines` | Reject | Loads unpinned remote instructions |
| OpenAI `playwright` and `aspnet-core` | Reject | A wrapper around Microsoft's tool, and a server-side guide |
| 34 of 111 Designer Skills | Reject | Off target, or too thin. Another 60 are reference only |

### Errors to avoid copying

| Error | Where |
|---|---|
| Large text defined as 18px, or 14px bold. WCAG uses points (24px and about 18.7px), so failing contrast would pass | Designer Skills `critique-color`; richhemsley3 `accessibility-auditor` |
| 44px touch targets listed as an AA requirement. AA is 24px (2.5.8); 44px is AAA (2.5.5) | Anthropic `accessibility-review` |
| Criterion 4.1.1 treated as current. WCAG 2.2 removed it | richhemsley3 `accessibility-auditor` |
| axe-core tags without `wcag21a` and `wcag21aa`, which skips real rules | cuellarfr `accessibility-audit` |
| Unsupported figures for how many issues automated testing finds | cuellarfr `accessibility-audit` |
| Criterion 1.3.4 missing, and empty buttons mapped to 2.4.4 instead of 4.1.2 | cuellarfr `accessibility-audit` |
| "8 words = 100% comprehension", weakly sourced | `ux-writing-skill` (`references/accessibility-guidelines.md`) and cuellarfr `ux-writing` |
| The three-click rule | Designer Skills `information-architecture`; cuellarfr `design-critique` |
| `padding-block-end` flips in right-to-left layouts. It does not | Designer Skills `localization-design` |
| Replacing `Pressable` with a gesture handler that has no accessibility role | Vercel `react-native-skills` |
| `@$1` for the first argument. In Claude Code that is the second | Three Anthropic design skills |

## 5. License and attribution actions

For `THIRD_PARTY_NOTICES.md`. This is a reading of the license files, not legal advice.

No text of these sources is in the plugin, so none of these actions is due now. They apply as soon as a passage is taken over. `tests/notices.test.cjs` checks the entries.

| Source | What we must do |
|---|---|
| Every adapted source | Record the repository, commit, original path, our file and what we changed |
| Impeccable | Include Apache-2.0, state changes and keep its attribution. If we use its iOS or Android files, add the notice for ehmo (MIT). Do not copy `consent-rules.js` (MPL-2.0). Credit Anthropic's `frontend-design` as its origin |
| Anthropic design plugin and `frontend-design` | Include Apache-2.0, state changes and credit Anthropic. The `frontend-design` license file names no copyright holder |
| Intent | CC0 requires no attribution. Credit it anyway, and do not use its name as branding |
| cuellarfr | MIT notice, "Copyright (c) 2026 Carlos C." |
| `ux-writing-skill` | MIT notice, "Copyright (c) 2026 Christopher Greer". cuellarfr's `ux-writing` is derived from it but omits this notice, so adapt the original |
| Designer Skills and designpowers | MIT notice for MC Dean |
| richhemsley3 | MIT notice, "Copyright (c) 2026 Rich Hemsley", if we use the flow output shape |
| Vercel `agent-skills` | MIT is stated without a license file. Supply the MIT text, Vercel's name, the URL and the commit |
| Vercel `web-interface-guidelines` | MIT notice, "Copyright (c) 2025 Vercel Labs" |
| OpenAI `security-best-practices` | Include Apache-2.0 from its folder and state changes |
| axe-core and `@axe-core/playwright` | MPL-2.0. **Project dependency only.** Cite rule IDs and link to the help pages. Never copy rule text, rule files or docs into our files, because those files would then fall under MPL-2.0. Write explanations ourselves from the W3C text |
| Playwright | Include Apache-2.0, state changes and carry its `NOTICE` for the skill text we adapt |
| android/skills | Include Apache-2.0 and state changes |
| flutter/agent-plugins | BSD-3-Clause notice, "Copyright 2026 The Flutter Authors". Do not use their name to endorse our plugin |
| dotnet/skills and dotnet/maui-labs | MIT notice, "Copyright (c) .NET Foundation and Contributors" |
| expo/skills | MIT notice, "Copyright (c) 2025-present 650 Industries, Inc. (aka Expo)" |
| vercel/next.js | MIT notice, "Copyright (c) 2025 Vercel, Inc." |
| callstackincubator/agent-skills | MIT notice, "Copyright (c) 2026 Callstack Incubator". Its copy of `react-native-testing` has no license file, so also credit callstack/react-native-testing-library (MIT) |
| twostraws `swiftui-pro` | MIT notice, "Copyright (c) 2026 Paul Hudson" |
| dadederk `ios-accessibility` | MIT notice, "Copyright (c) 2025 Daniel Devesa Derksen-Staats", if we reuse text |
| linuxdevel/Avalonia-skills | MIT notice, "Copyright (c) 2026 Arne Brune Olsen (linuxdevel)", if we reuse text |
| Axe.Windows, FlaUI | None while they remain project dependencies |
| vuejs-ai | MIT notice, "Copyright (c) 2025 hyf0, SerKo" |
| Angular | MIT notice, "Copyright (c) 2010-2026 Google LLC" |
| gstack | Take Impeccable-derived ideas from Impeccable, not from gstack |
| Figma | None. Nothing from Figma is used |

**Pinned text on Windows:** Git can change line endings and break hash checks. Mark copied upstream text as `-text` in `.gitattributes`.

## 6. Corrections to source names in the spec

| The spec says | What it really is |
|---|---|
| Anthropic UX Writing | `ux-copy` |
| Anthropic Design System Management | `design-system` |
| Anthropic Accessibility Review | The name is right, but it targets WCAG 2.1. Use its report tables only |
| Anthropic User Research | A short outline. `research-synthesis` is more useful |
| Intent `blueprint` for `ux-blueprint` | A service blueprint, which is a different document |
| Intent `evaluate` for usability testing | An expert review. Test planning is in `investigate` |
| Impeccable Critique | The command `/impeccable critique`, inside a single skill. It reviews built interfaces only |
| gstack Plan Design Review | Edits a plan in the author's own context, so it is not an independent review |
| UI/UX Pro Max for `design-system` | Rejected (section 4). Remove it as a source |
| "Suitable Designer Skills modules" for information architecture | `navigation-patterns` and `search-ux` |
| Figma's Design to Code, and OpenAI's Figma Implement Design | Both dropped under D1 |
| openai/skills | Deprecated in favor of `openai/plugins`. We still use its security rules, at the pinned commit |
| dotnet/maui for app skills | Its skills are for people who work on MAUI itself. App skills are in `dotnet/skills` and `dotnet/maui-labs` |
| vuejs-ai/skills | A community experiment, not an official Vue project |
| Vercel Web Design Guidelines for accessibility | A static check of UI code, not a WCAG audit. Its rules are now a pinned copy |
| Vercel React Best Practices | A list of rules, not a way to measure. Use it only after measuring a problem |
| Not listed | Add content-designer/ux-writing-skill |

## 7. What was built

Taken from the notes of each build. "Read" names what the authors opened, and "in part" what they did not read to the end. Everything under "Method that we use" is in our own words.

A search on 2026-12-29, repeated when all skills were merged, compared our skills, agents, playbooks, commands, profiles, code, documentation, examples, tests and evaluation with the text files of all sources here that we have at hand. For Playwright and Angular these were only the skills. It looked for runs of 12 and 8 equal words, and in the skills, agents, playbooks and profiles also of 6. It found usual code and HTML, addresses, names of standards and short common phrases, and one piece of outside code: the random generator in `frontend-testing`, which is in the [notices](../THIRD_PARTY_NOTICES.md#mulberry32).

### Skills

| Skill | Read | Method that we use | Chosen base not used, and other differences |
|---|---|---|---|
| using-ux-superpowers | None noted | Our own rules | As planned |
| ux-brief | Intent `strategize`; Impeccable `shape`; Product Superpowers `writing-prd`, `user-story-writing`, `product-discovery` and `pm-feedback-synthesis` (in part), for `references/import.md` | Say for each bet what would show that it is wrong. Few questions, each with a proposed answer. A small brief | |
| ux-research | cuellarfr `ux-research` (in part); Designer Skills `qual-quant-triangulation` and `survey-design`; Anthropic `research-synthesis` and `user-research`; Intent `investigate` (in part) and `strategize`; Impeccable `shape` | One note for each observation with its source, before any group. Observation apart from interpretation. Counts instead of "most". What was not studied | |
| ux-blueprint | Intent `specify` and `wireframe`; richhemsley3 `ux-flow-planner` | A table of screens | Intent `blueprint` and Designer Skills `service-blueprint` were not read |
| information-architecture | Intent `organize`; Designer Skills `navigation-patterns`, `search-ux` and `information-architecture`; richhemsley3 `information-architect` | Areas from what people do. Labels that say what is behind them. Main, local and rare entries. What follows when nothing is found | Nothing from richhemsley3 |
| user-flow-design | Intent `journey`; Designer Skills `user-flow-diagram`; richhemsley3 `ux-flow-planner`; cuellarfr `journey-mapping` (in part) | Several ways in, and coming back later. The usual way first. Mermaid from top to bottom | Nothing from cuellarfr |
| interaction-design | Intent `fortify` and `include`; cuellarfr `interaction-design` (in part); Designer Skills `form-design` and `state-machine`; Impeccable `harden` | States that mix. Undo before asking | |
| wireframe-design | Intent `wireframe`; Designer Skills `wireframe-spec` and `responsive-design`; richhemsley3 `wireframe-agent` | Structure before look. Notes that say why | |
| ux-writing | content-designer `ux-writing-skill` (in full); Intent `localize` and `articulate`; Designer Skills `localization-design` and `ux-writing`; Impeccable `clarify`; Anthropic `ux-copy` | Parts of an error, and tone by situation. No promise of a cause that the system cannot know. Whole sentences, plural forms, room for longer languages | The "8 words = 100%" figures were left out |
| design-system | Impeccable `document`; cuellarfr `design-systems` and `design-tokens` (in part); Anthropic `design-system`; Designer Skills `motion-system` | Search the code for tokens in an order, and overwrite nothing. States and variants of a component | The page `system.html` with the whole system is our own |
| visual-design | Anthropic `frontend-design`; Impeccable `craft-floor`, `new-work` and `new-work-world`; Designer Skills `concept-selection` and `parallel-concepts` | One bold thing. Look at your own pictures. Say where and in what light people look at the screen (`craft-floor`). Inherit an established look. Know the usual looks of machines. Every direction must be able to win, and the choice is recorded | gstack `design-consultation` was not read |
| prototype-design | None noted | Our own: the request, the return and the revisions of a design | |
| ux-critique | Impeccable `critique`, finish reviewer and `audit`; cuellarfr `design-critique` (in part); Designer Skills `critique-screen`; Intent `evaluate` (in part) | A first look before the files. An element and a reason for each finding. Critique by fidelity | One reviewer, not two that work apart from each other. The comparison with earlier screens is our own |
| accessibility-review | cuellarfr `accessibility-audit`; Intent `include` (in part); Anthropic `accessibility-review` | Automated and manual checks apart | The Vercel guidelines were not read for this skill. 44 pixels are not called an AA requirement, and there are no percentages of what automation finds. Of axe-core only rule IDs are named |
| usability-testing | Intent `investigate` and `evaluate` (in part); cuellarfr `ux-research` (in part); Designer Skills `test-scenario` | Four questions of a walkthrough. A task names the goal and not the way | |
| ux-handoff | None noted | Our own: criteria for each requirement, trace, questions left open | The planned base, Anthropic `design-handoff`, is not noted as read |
| ux-verification | Impeccable finish reviewer and `audit`; Playwright `playwright-trace` and `playwright-cli`; dotnet/skills `test-evidence`; Next.js `next-dev-loop`; Microsoft `winui-ui-testing` | Open every picture. Compare state by state. Keep "checked", "not proven" and "not covered" apart | Web only. The adapters for native apps are not built |
| frontend-architecture | vuejs-ai `vue-best-practices`; Angular `angular-developer` (in part) | Split by what changes together. Look at the version first | |
| component-development | Vercel `composition-patterns` and web interface guidelines; Angular `angular-aria.md` (in part) | Switches that exclude each other become one named property. Children replace properties for each piece. The list of states was checked against the guidelines | Nothing from Angular |
| design-to-code | Vercel `composition-patterns`; gstack `design-html` | One value for the state of a screen instead of several flags. Compare pictures, the most important states at three widths | The way to build from a design that came from outside is our own |
| client-state-management | vuejs-ai `state-management.md`; ten rules of Vercel `react-best-practices` | The lightest place that fits. Compute instead of store | Nothing from Angular signals |
| api-integration | Angular `http-client.md`; OpenAI `security-best-practices` (in part) | A type of an answer is only a claim. No status means no answer. Nothing secret in the bundle, no token in `localStorage` | |
| frontend-performance | Vercel `react-best-practices`, about 16 rules (in part); web.dev, MDN and W3C on what is measured | The three limits of Core Web Vitals and their 75th percentile. Measure before and after | The Vercel rules were only compared. The Vue and Angular files were not read |
| frontend-testing | Playwright `playwright-component-testing`; vuejs-ai `vue-testing-best-practices`; android `testing-setup` and Callstack `react-native-testing` (in part) | Nothing noted as taken. The sources mostly explain tools | The Angular file was not read. The random generator is outside code, see the notices |

### Technology profiles

| Profile | State | Built from |
|---|---|---|
| React, as `profiles/react-vite` | Built, for React with Vite | The documentation of React, Vite and Vitest, linked at each rule. Rules without a link are marked as ours. As a checklist: the list of rules of Vercel `react-best-practices` without the rules themselves, the file names of `composition-patterns`, and the start and the headings of the OpenAI rules for React |
| The other ten in section 2 | Not built | |

### Agents, playbooks and comparisons

- The ten agents and the four playbooks name no source. They follow our own architecture and skills.
- The order of work beside Superpowers and Product Superpowers was written after reading both. It names their skills and takes no text from them.
- C1, C5 and C8 have tasks and graders in `evals/`, and so has a set of 60 short requests that asks if Claude finds the right skill. The set and the graders are our own. The other comparisons are not built.
