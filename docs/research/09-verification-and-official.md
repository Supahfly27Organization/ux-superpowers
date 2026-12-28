# 09. Verification tooling and official framework skills

Date: 2026-12-28. Everything here comes from reading source, docs and API metadata. **Nothing was executed or installed**: no Playwright, axe, emulator or upstream script ran.
Token figures are characters / 4. "Judgment" marks my opinion; the rest is what files or the API say.

Clone roots (under `<scratch>/`): `upstream/`, `upstream-extra-04/`, `upstream-extra-09/`.

## 0. Rule applied: no third-party systems

User decision relayed by the coordinator: discard every skill that needs an external product, account, paid license, API key or hosted service. Such skills are **REJECT**, never REFERENCE or OPTIONAL-INTEGRATION.

How I applied it (judgment):

- **Local** = runs with the project's own packages, platform SDK, emulator, or a free open-source tool on the machine.
- **Hosted** = needs a hosted service, account, key or vendor product. REJECT.
- **Local, strip X** = the method works locally; one optional passage names a hosted service. Remove the passage when adapting.
- Apple work needs macOS and Xcode. That is a limitation, not a rejection.
- Method for section 5 tables: I read the skills named as read. For the others I used the description plus a keyword scan for service names. Those rows say "scan". A scan can miss a dependency.

**Borderline, needs a decision from the coordinator:** three free, open-source, account-free local tools are still separate downloads: `winapp` CLI (Microsoft, MIT, sends anonymous usage data by default, opt-out), `agent-browser` (vercel-labs, Apache-2.0, global npm install), `android` CLI (Google, installer via `curl | bash`; its license was not verified). I kept them as optional adapters that are used only when already installed. A stricter reading would reject them too, leaving the framework's own test runner.

## 1. Playwright

Repo `microsoft/playwright`, clone HEAD `854ed017757ddb4c8f064fbc8360e1f6e2c8921e` (2026-12-27), tree version 1.67.0-next, latest release v1.66.1 (2026-12-18), Apache-2.0 with NOTICE, 103,695 stars, Node >= 20. npm: `@playwright/mcp` 0.0.88, `@playwright/cli` 0.1.27. Separate repos: `microsoft/playwright-cli` (16,253 stars) and `microsoft/playwright-mcp` (41,590), both Apache-2.0.

Local only: yes. No account or service.

### 1.1 Shipped skills

All in `packages/playwright-core/src/tools/skills/`. The project's own Playwright (1.62.0+) can copy them with `npx playwright init-skills --loop=claude`; that overwrites existing copies.

| Skill | Size | What it does | Verdict |
|---|---|---|---|
| `playwright-cli/SKILL.md` | 2,148 words, ~4.4k tok, 10 refs ~14.5k tok | Drives a browser from the shell, snapshots, route mocking, emulation, test generation and healing | ADAPT parts |
| `playwright-component-testing/SKILL.md` | 1,360 words, ~2.6k tok, refs ~6.1k tok, React and Vue templates | Story gallery plus the built-in `mount` fixture | ADAPT |
| `playwright-trace/SKILL.md` | 999 words, ~1.7k tok | Reads a trace from the CLI, with JSON output | ADAPT |

**playwright-cli.** Reusable: detection with `npx --no-install playwright --version`; `--raw` and `--json`; emulation of colour scheme, reduced motion, forced colours and contrast; route mocking with a status code for error states; snapshot diffs. Gaps: no gate verdict, no WCAG method, no comparison with a design artifact. Concerns:
- tells the agent to run `npm install -g @playwright/cli@latest` when missing, and `npm init playwright@latest` in the test-generation reference;
- can attach to the user's real browser profile;
- `show --annotate` waits for a person;
- `references/test-generation.md:303` says to update the spec "to match what the app really does, then keep going". That conflicts with our rule that the design source of truth never changes silently.
- its own healing section is safer than the healer agent: line 413 says stop and ask when unclear, line 423 allows `fixme` only after the user confirms a bug.

**playwright-component-testing.** `mount` is built in since 1.62. Vite apps need no extra package; others, including Next.js, need Vite as a dev dependency. The older experimental component-testing packages are gone at HEAD; docs tell users to stay on 1.62 until migrated.

**playwright-trace.** JSON summary holds metadata, action totals, network errors, console errors and page errors. The skill states that action counts "describe recorded action errors, not the test's final result", so a trace is diagnostic, not a verdict. Traces extract into one shared `.playwright-cli/trace` directory and opening another trace deletes the previous one (`traceUtils.ts:29`), so parallel agents must serialise or use separate working directories.

Not relevant: the repo's `.claude/skills/*` are contributor tooling.

### 1.2 Test agents: not gate evidence

`packages/playwright/src/agents/playwright-test-{planner,generator,healer}.agent.md`, installed by `npx playwright init-agents --loop=claude`, which writes `.claude/agents/*.md` and `.mcp.json`. The planner has `browser_run_code_unsafe`, which the docs call RCE-equivalent.

**Healer confirmed unsafe**, `playwright-test-healer.agent.md` lines 51-55:
- continue "until the test runs successfully without any failures";
- if the error persists and it believes the test is correct, "mark this test as test.fixme() so that it is skipped";
- "Do not ask user questions ... do the most reasonable thing possible to pass the test."

It may also change assertions and expected values. A `fixme` test reports status `skipped`, so the exit code stays 0. **Verdict: REJECT healer** for gates. Planner and generator: REFERENCE for the plan format only.

### 1.3 Visual comparison

Sources: `docs/src/test-snapshots-js.md`, `docs/src/api/params.md`, `class-testconfig.md`, `packages/playwright/src/matchers/toMatchSnapshot.ts`.

- `toHaveScreenshot` retakes until two consecutive shots match, then uses pixelmatch.
- `threshold` defaults to 0.2 (per-pixel colour distance). `maxDiffPixels` and `maxDiffPixelRatio` are unset, so any pixel over the threshold fails.
- Animations are disabled and the caret hidden by default. `mask` covers locators with a pink box; `stylePath` injects CSS to hide volatile parts.
- Baselines are named per project and platform (`...-chromium-darwin.png`). Docs say rendering varies with OS, hardware and headless mode, so compare only in the environment that made the baseline.
- `snapshotPathTemplate` can drop the platform from the name, which removes that protection.
- WebP lossless baselines exist since 1.62; the default type is configurable since 1.64.

**Missing baselines, checked in `toMatchSnapshot.ts` `handleMissing`:**

| `--update-snapshots` | Missing baseline |
|---|---|
| `none` | fails, writes no baseline |
| absent (`default`) | writes the baseline and records an error, so the run fails once; the next run passes |
| `missing`, `changed`, `all` | writes the baseline and **passes** |

`ignoreSnapshots` or `--ignore-snapshots` skips visual checks silently.

**Limit:** Playwright compares the app with its own earlier screenshot. It does not compare with a Claude Design artifact. A baseline only proves design fidelity if somebody approved that baseline against the artifact.

### 1.4 Aria snapshots

`toMatchAriaSnapshot` matches partially by default: omitted attributes are ignored and `/children` is `contain`; `equal` and `deep-equal` are stricter. `ariaSnapshotJSON` exists since 1.63. Output changes between versions (1.65 dropped unrendered text, 1.66 added `[required]`), so record the Playwright version. Use as structure evidence, not as an accessibility pass. `page.accessibility` was removed in 1.57.

### 1.5 Repeatable, machine-readable gate evidence

Use the JSON reporter (`--reporter=json`, `PLAYWRIGHT_JSON_OUTPUT_FILE`). Schema: `packages/playwright/types/testReporter.d.ts:267-350`: `stats {startTime, duration, expected, unexpected, flaky, skipped}`, and per test `status`, `expectedStatus`, `annotations`, `projectName`, `results[]` with `retry`, `errors[]`, `attachments[]`.

The gate evaluator (we write it) must recompute from JSON and not trust the exit code:

1. `unexpected == 0`; `flaky == 0` (or `--fail-on-flaky-tests`).
2. `skipped == 0`, with no `skip`, `fixme` or `fail` annotation, unless a recorded waiver names the test.
3. Every required test ID is present and ran; `expected > 0`. Do not accept `--pass-with-no-tests`, `--last-failed` or `--only-changed`.
4. Run with `--forbid-only` and `--update-snapshots=none`; confirm `ignoreSnapshots` is false.
5. Record commit, Playwright version, browser, OS, viewport, config hash and baseline hashes.
6. Keep traces for the gate run. Tracing is off by default, and `on-first-retry` leaves no trace of a clean pass.
7. Diff the tests. Weakened assertions, wider thresholds or new masks go to a reviewer who did not implement the change.
8. A new or changed baseline is an approval event with an approver, not a test result.

Suggested evidence record (judgment):

```json
{ "gate": "ux-verification", "status": "pass|fail|needs-review|not-run",
  "tool": {"name": "playwright", "version": "", "source": "project"},
  "env": {"os": "", "browser": "", "viewport": ""},
  "commit": "", "configHash": "", "command": "",
  "required": [{"id": "", "status": "", "attachments": []}],
  "baselines": [{"path": "", "sha256": "", "approvedBy": "", "artifact": ""}],
  "waivers": [{"id": "", "reason": "", "approver": ""}],
  "notRun": [{"check": "", "reason": ""}] }
```

### 1.6 MCP server

Capabilities beyond the core are opt-in (`--caps`). Headed by default. Playwright docs recommend the CLI for coding agents and MCP for exploratory loops. `allowedOrigins`, `blockedOrigins` and secret redaction exist; the source calls redaction a convenience, not a security feature. **Verdict: OPTIONAL-INTEGRATION** for exploration; gate evidence should come from the test runner.

### 1.7 Version floor

Via the API: `init-agents` in 1.56+, `cli` hidden in 1.59-1.61 and public from 1.62, `mcp` and `init-skills` from 1.62. The trace CLI was announced in 1.59. First version with `trace --json`: not verified.

## 2. axe-core

Repo `dequelabs/axe-core`, HEAD `a2d21d2becd4d3c6fe391b5b54f48b71119e744d` (2026-12-17), v4.14.1 (2026-11-12), **MPL-2.0**, 8,093 stars. `@axe-core/playwright` 4.14.1, MPL-2.0, depends on `axe-core ~4.14.1`, engines Node >= 22.12.0 (higher than Playwright's 20). Local only: yes. The paid axe products are not needed.

### 2.1 WCAG 2.2 coverage, counted from the 105 rule files in `lib/rules/`

| Tag | Rules | Notes |
|---|---|---|
| `wcag2a` | 62 | |
| `wcag2aa` | 3 | color-contrast, meta-viewport, valid-lang |
| `wcag21a` | 1 | label-content-name-mismatch |
| `wcag21aa` | 3 | autocomplete-valid, avoid-inline-spacing, css-orientation-lock (experimental) |
| **`wcag22aa`** | **1** | **target-size (2.5.8), `enabled: false`** |
| `wcag2aaa` | 3 | off by default |
| `best-practice` | 30 | not WCAG failures |

- `doc/rule-descriptions.md:90` says target-size is disabled "until WCAG 2.2 is more widely adopted".
- Selecting by tag runs it anyway (`lib/core/utils/rule-should-run.js`). A run without tags does not.
- Playwright's own axe example lists only the 2.0 and 2.1 tags, so copying it skips 2.2 entirely.
- No rule covers 2.4.11 Focus Not Obscured, 2.5.7 Dragging, 3.2.6 Consistent Help, 3.3.7 Redundant Entry or 3.3.8 Accessible Authentication. These need scripted or manual checks.
- Tags `wcag221`, `wcag222`, `wcag224` mean criteria 2.2.1, 2.2.2, 2.2.4. They are not WCAG 2.2 tags.
- The README claims axe finds "on average 57% of WCAG issues automatically". That is the vendor's figure.

Use: `withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'])`; run `best-practice` separately as advisory.

### 2.2 `incomplete` results

`doc/API.md:671,698`: incomplete means axe could not decide, because of technical limits **or a JavaScript error**. Our rules (judgment):

- never count `incomplete` as a pass, and always print the count;
- open a manual-review item per rule and target, closed only by a recorded disposition from a reviewer;
- if caused by an error, fix and rerun;
- `violations` block;
- store the full JSON: violations, incomplete, passes, inapplicable, engine version, URL, timestamp.

`@axe-core/playwright` swallows frame injection failures in an empty catch. Look for the `frame-tested` rule under `incomplete` to find untested frames. It is tagged `best-practice` and `review-item` (`lib/rules/frame-tested.json`), so a run limited to WCAG tags would leave it out: enable it explicitly or check frames separately. `withRules`, `withTags` and `options` override each other.

### 2.3 MPL-2.0 (reading of the license text, not legal advice)

| Choice | Effect |
|---|---|
| Use the project's installed axe | We distribute nothing. **Recommended.** |
| Bundle `axe.js` unmodified | Allowed in a larger work (section 3.3). Keep notices and license, and tell users where to get the source. |
| Copy rule text, rule JSON or docs into our files | Those files become covered (section 1.10). Would need separate MPL-marked files. Avoid. |
| Cite rule IDs and link to help pages | Fine in my reading; write explanations ourselves from W3C text. |

**Verdict: OPTIONAL-INTEGRATION** as a project dependency. Do not bundle, do not copy.

## 3. anthropics/skills `webapp-testing`

HEAD `719bc4d770751e89b8937629f83a2f87bcdef070`, 213,004 stars. The repo has no overall license; this skill has its own `LICENSE.txt`, Apache-2.0. Last change to the skill 2026-04-20. 501 words, ~1k tok, `scripts/with_server.py` and three Python examples. Needs Python and the `playwright` pip package. Local only: yes.

Problems, from reading the script and text:
- `subprocess.Popen(shell=True)` on the given command; `stdout`/`stderr` piped and never drained, so a chatty server can block; `terminate()` may orphan the child on Windows.
- Ready means only that the port is open, so another process on that port passes.
- Recommends `networkidle` and `wait_for_timeout`; Playwright's healer text says never to wait for `networkidle`.
- Tells the agent not to read the script source. Uses `/tmp` paths.
- No assertions, accessibility, visual diff or report.

**Verdict: REFERENCE**, for "look first, then act". Playwright's `webServer` setting replaces the script.

## 4. Detecting tools without installing (judgment)

1. Look for `playwright.config.*`, and `@playwright/test` in `package.json` and the lockfile. Also check for Playwright in Python, .NET and Java projects.
2. Ask the local copy only: `npx --no-install playwright --version`. Never bare `npx playwright`, never `@latest`: both can download.
3. Browser missing shows as "Executable doesn't exist at" on launch (`packages/playwright-core/src/server/registry/index.ts:555`). Report it; do not run `playwright install`.
4. Find `@axe-core/playwright` or `axe-core` in the project. With `axe-core` alone, use the `axeSource` option.
5. Compare against the version floor in 1.7 and the Node floor in section 2.

Tool status: `available`, `tool-missing`, `browser-missing`, `version-too-old`, `not-applicable`.
Check result: `pass`, `fail`, `needs-review`, `not-run`.

When missing, the gate says **NOT RUN, blocked**, never pass. The report gives: which checks did not run, which requirements lack evidence, the exact install command for a person to approve, alternatives (existing CI, recorded manual evidence), and who waived it if waived.

## 5. Official framework skills

### 5.1 .NET MAUI

**`dotnet/maui` has no general skill for app developers.** HEAD `833ac1b95b564fd80e24646a4a7d858a7970ca08`, MIT, 23,327 stars. All 26 `.github/skills/*` are maintainer automation, and `docs/NuGetPackageSkills.md` says consumer guidance must not go there. The one exception is `src/Controls/src/NuGet/skills/microsoft-maui-controls-upgrade-to-11/SKILL.md` (685 words, refs ~5.2k tok), which covers only the upgrade to version 11. REFERENCE.

**`dotnet/skills`**: `33c0c744b09ba5c8c0f73b0ec12cbedbc8806412` (2026-12-18), MIT, 6,651 stars, 98 SKILL.md files. **Confirmed: 8 MAUI skills, no WPF skill.** Path `plugins/dotnet-maui/skills/`. Has evals in `tests/dotnet-maui`. I read maui-theming; the rest by headings and scan.

| Skill | Tok SKILL / refs | Local or hosted | Verdict |
|---|---|---|---|
| maui-theming | 4.1k / 1.1k | Local | ADAPT |
| maui-safe-area | 3.2k / 2.2k | Local | ADAPT |
| maui-collectionview | 5.1k / 1.8k | Local | ADAPT |
| maui-shell-navigation | 3.8k / 2.3k | Local | ADAPT |
| maui-data-binding | 3.7k / 1.0k | Local | ADAPT |
| maui-dependency-injection | 3.6k / 1.1k | Local | REFERENCE |
| maui-app-lifecycle | 2.3k / 1.4k | Local | REFERENCE |
| dotnet-maui-doctor | 2.4k / 8.7k | Local; iOS needs macOS and Xcode | REFERENCE, environment setup |

maui-theming is strong: never call `MergedDictionaries.Clear()`, when to use DynamicResource, and Android `ConfigChanges.UiMode`. Gaps: no accessibility, no UI testing.

Also in that repo: `plugins/dotnet-test/skills/test-evidence` (Local, MIT). It separates "executed | static prediction | unverified" and never merges them. **ADAPT that vocabulary into our gates.** `syncfusion-blazor-toolkit-install` and `use-igniteui-blazor` are built around third-party vendor products: **REJECT**.

**`dotnet/maui-labs`** (new find): `2b4f9b422915a1feef4db035bf4a9df82748670f` (2026-12-25), MIT, 253 stars. The README calls it "Experimental and pre-release". 24 skills in `plugins/dotnet-maui/skills/`, 10 in `plugins/dotnet-maui-tooling/skills/`.

| Skill | Words | Local or hosted | Verdict |
|---|---|---|---|
| maui-accessibility | 507 | Local | **ADAPT**, the only official MAUI accessibility skill found |
| maui-ui-patterns | 607 | Local | ADAPT |
| maui-unit-testing | 557 | Local | ADAPT |
| maui-localization-theming | 466 | Local | ADAPT |
| maui-performance, maui-app-architecture, maui-project-structure, maui-current-apis | 489-738 | Local | ADAPT facts |
| maui-networking-offline-data | 1,160 | Local (scan) | REFERENCE |
| maui-devflow-debug, devflow-automation, devflow-connect | 671 (automation) | Local, open-source package in the app | OPTIONAL-INTEGRATION |
| maui-ai-debugging | 5,718 | Local (scan) | REFERENCE, too long |
| maui-auth-secure-storage | not counted | Needs an identity provider | **REJECT** |
| maui-notifications-deep-links | not counted | Push part uses Firebase, APNs, Azure Notification Hubs | **REJECT** |
| maui-devflow-session-review | not counted | Product feedback flow | REJECT, not needed |

DevFlow reads the visual tree, taps by AutomationId and takes screenshots on Android, iOS, Mac Catalyst and Windows. It needs a package and `AddMauiDevFlowAgent()` in the app, so it changes the project: use only when already present, and only under `#if DEBUG`. One sample carries hard-coded test password defaults; do not copy.

Runner-up: `davidortinau/maui-skills` (`79bb4bfd`, MIT, 185 stars, last push 2026-07-06, 41 skills). Personal, older. Not read in depth.

### 5.2 WPF and WinUI

**No official WPF app-development skill found** by repo and code search.

`microsoft/win-dev-skills` (`36b01ada`, MIT, 540 stars) holds 11 WinDbg skills and points to **`microsoft/winappCli`**: `6a0d8fa79f3078ba94ca1ad174d3cb62902508ad`, MIT, 1,438 stars. WinUI skills are in `plugins/winui/agent-plugin/skills/`, CLI skills in `plugins/winapp/skills/`.

| Skill | Tok SKILL / refs | Local or hosted | Verdict |
|---|---|---|---|
| **winui-ui-testing** | 5.7k / 0 | Local, needs free `winapp` CLI 0.7+ | OPTIONAL-INTEGRATION; **ADAPT the evidence shape** |
| winapp-ui-automation | 9.8k / more | Local, same CLI | OPTIONAL-INTEGRATION |
| winui-code-review | 1.6k / 3.2k | Local | REFERENCE; `x:Bind` and resource advice is WinUI only |
| winui-design | 3.5k / 4.3k | Local | REFERENCE |
| winui-wpf-migration | 2.6k / 24.1k | Local | REFERENCE for WPF/WinUI differences only |
| winui-dev-workflow | 2.1k / 0 | Local, same CLI | REJECT, out of scope |
| winui-setup | 2.1k / 0 | Installs the CLI "without asking" | REJECT, breaks our no-auto-install rule |
| winui-packaging | 1.8k / 1.4k | Names Partner Center and a DigiCert timestamp server | REJECT, out of scope and external |
| winapp-signing | not counted | Azure signing (20 mentions, scan) | REJECT |

winui-ui-testing states it covers "WinUI 3, WPF, WinForms, Win32". It writes `test-results.json` (target, app PID, passed, failed, results, screenshots), exits 1 on failure, and refuses to treat an empty inspection as an accessibility pass. Real pointer and keyboard input needs an unlocked desktop. Telemetry is on by default (`plugins/winapp/README.md:38`). The `winapp` plugin README also says its agent installs the CLI with WinGet or npm when missing, so do not install that plugin as is. Avalonia support through UI Automation: plausible, not verified.

Local libraries for WPF verification, metadata and README only: `microsoft/axe-windows` (MIT, 161 stars, pushed 2026-11-05; NuGet package that scans a running Windows app by process ID) and `FlaUI/FlaUI` (MIT, 3,256 stars, pushed 2026-08-13). Axe.Windows fits the WPF accessibility gate better than axe-core, which only reads web pages.

Community: `managedcode/dotnet-skills` `catalog/Frameworks/WPF/skills/wpf` (`10af17a94050dc79507a291c05a993337942d16f`, MIT, 538 stars, ~3.6k tok plus ~9k tok refs). Decent MVVM content, vendor promotion links to strip. REFERENCE. `christian289/dotnet-with-claudecode` (`0ac6c06f`, MIT, 43 stars, ~29 skills): not read.

### 5.3 Next.js

`vercel/next.js`: `86f777b88d054365ae13fee17b63d419d8f57d8f` (canary), MIT, 144,156 stars, latest release v16.5.3. **Confirmed: 7 skills in `skills/`.** None needs a Vercel account; the "vercel" matches are GitHub links plus one example environment variable.

| Skill | Tok SKILL / refs | Local or hosted | Verdict |
|---|---|---|---|
| **next-dev-loop** | 2.8k / 0 | Local; Next 16.3+, Turbopack, agent-browser 0.31.1+ | OPTIONAL-INTEGRATION; ADAPT the four-way check |
| next-bundle-optimizer | 3.2k / 2.3k | Local | ADAPT the audit-then-fix split |
| next-cache-components-adoption | 8.4k / 1.8k | Local; may call `npx skills add` | REFERENCE |
| next-cache-components-optimizer | 5.9k / 6.9k | Local, strip preview-deploy example | REFERENCE |
| next-partial-prefetching-adoption | 7.0k / 2.0k | Local | REFERENCE |
| next-partial-prefetching-optimizer | 3.1k / 3.6k | Local | REFERENCE |
| next-performance | 0.5k / 0 | Local; may call `npx skills add` | REFERENCE, router |

next-dev-loop checks that a page compiles, runs, behaves, and is right at React level, using `/_next/mcp`. It stops when prerequisites are missing. It has an opt-in feedback block to leave out.

`vercel-labs/next-skills` (`c522619e`, 998 stars, no license) is retired. `next-best-practices` is gone as a skill: the knowledge now ships in `node_modules/next/dist/docs/`. **Our profile should read those installed docs, which match the project's version.**

### 5.4 Flutter

`flutter/skills` was **renamed `flutter/agent-plugins`**: `4525385100af3536abbe04230bcf2fea265ae56d` (2026-12-18), BSD-3-Clause, 3,283 stars, 10 flutter and 15 dart skills in `skills/`. `dart-lang/skills` (`f8b0bb93`, BSD-3, 579 stars) has the same 15 dart skills.

| Skill | Tok | Local or hosted | Verdict |
|---|---|---|---|
| flutter-add-widget-test (read) | 1.6k | Local | ADAPT |
| flutter-add-integration-test (read) | 1.8k | Local, strip Firebase Test Lab step (line 66 on); uses Dart MCP | ADAPT |
| flutter-build-responsive-layout | 1.7k | Local (scan) | ADAPT |
| flutter-fix-layout-issues | 1.3k | Local (scan) | ADAPT |
| flutter-apply-architecture-best-practices (read) | 1.6k | Local; assumes provider and freezed | REFERENCE |
| flutter-add-widget-preview | 2.0k | Local (scan) | REFERENCE |
| flutter-setup-declarative-routing, -localization | 2.1k, 1.7k | Local (scan) | REFERENCE |
| flutter-use-http-package, -implement-json-serialization | 1.6k, 1.4k | Local (scan) | REFERENCE, off topic |
| 15 dart-* skills | not counted | Local (scan) | REFERENCE; dart-add-unit-test is the useful one |

Metadata says the text was model-generated. Examples import `package:material_ui/material_ui.dart`, because Material moved out of the SDK; older projects need the old import, so check the version first. Gaps: **no accessibility skill, no golden-test workflow, no theming or state-management skill.** Flutter's docs repo has `accessibility-testing.md` to write from.

### 5.5 Jetpack Compose

`android/skills`: `c3391a1fd07434c7d4e4b34838cbca26e5f569d0` (2026-12-24), Apache-2.0, 11,203 stars, **46 skills**.

| Skill | Tok SKILL / refs | Local or hosted | Verdict |
|---|---|---|---|
| testing/testing-setup (read) | 2.6k / 12.6k | Local | ADAPT the matrix; remove default installs |
| jetpack-compose/adaptive (read) | 5.6k / 27.4k | Local | ADAPT |
| jetpack-compose-performance (part read) | not counted / large | Local | ADAPT facts |
| compose-m2-to-m3-migration, migrate-xml-views-to-jetpack-compose | not counted | Local (scan) | REFERENCE |
| navigation-3, navigation-event | not counted | Local (scan) | REFERENCE |
| edge-to-edge | not counted | Local (scan) | ADAPT facts |
| devtools/android-cli (read) | 9.3k | Local tool, free | OPTIONAL-INTEGRATION |
| android-profiler, r8-analyzer, anr-audit-and-fix, bitmap-memory-analyzer | not counted | Local (scan); the bitmap skill mentions Play Console | REFERENCE, off topic |
| wear-*, glance-*, leanback, glasses, projected, ink-*, camerax, media3, litert-*, ml-kit-*, mlkit-agent-api, appfunctions, agp-9, android-*-security, cars, credential-holder/-issuer/-verifier | not counted | Not assessed one by one | Out of scope |
| phone-number-verification | not counted | Carrier tokens, Firebase | **REJECT** |
| verified-email, restore-credentials | not counted | Identity provider, backend, Firebase mentions | **REJECT** |
| engage-sdk-integration, play-billing-library-version-upgrade, play-policy-insights | not counted | Google Play services or store account | **REJECT** |
| ios-to-android | not counted | 26 Firebase mentions, not read | **REJECT**, also off topic |

testing-setup is the best native test-strategy text I found: nine window sizes, font scale 1.5, semantic matchers first. It installs Hilt, JaCoCo, Robolectric and Dropshots by default and asks the user questions, so both parts must change. android-cli gives a JSON UI tree, screenshots and pass/fail "journeys"; it installs by `curl | bash`, which we must not run. The README says Google leaves out basic Compose practice on purpose. No accessibility skill.

Unread: `Meet-Miyani/compose-skill` (`5841d1e1`, MIT, 312 stars; checkout failed on a long path).

### 5.6 React Native and Expo

`expo/skills`: `759923e0f388dbdab41d014a47fbf87a74bf6621` (2026-12-17), MIT, 4,477 stars, 25 skills (23 in `plugins/expo/skills`, 2 experiments).

| Skill | Tok SKILL / refs | Local or hosted | Verdict |
|---|---|---|---|
| **expo-design-system** (read) | 4.8k / 4.2k | Local, strip feedback section | **ADAPT** |
| expo-native-ui (read) | 3.3k / 10.7k | Local, strip `eas-cli build` and feedback | ADAPT |
| expo-router | 1.8k / 10.7k | Local (scan) | REFERENCE |
| expo-ui | 1.8k / 4.2k | Local (scan) | REFERENCE |
| expo-animation | 4.8k / 4.2k | Local (scan) | REFERENCE |
| expo-data-fetching | 3.4k / 2.8k | Local (scan) | REFERENCE |
| expo-project-structure, expo-upgrade, expo-dom, expo-module, expo-brownfield, expo-web-to-native | not counted | Local (scan), strip EAS mentions | REFERENCE |
| expo-mascot, expo-migrate-module | not counted | Local (scan) | Out of scope |
| eas-app-stores, eas-hosting, eas-observe, eas-simulator, eas-update, eas-update-insights, eas-workflows | not counted | Expo account, hosted, "costs apply" | **REJECT** |
| expo-overview (read) | not counted | Router into EAS | **REJECT** |
| expo-dev-client | not counted | Written around EAS Build and TestFlight; local builds are free | **REJECT** |
| expo-app-clip | not counted | Apple Developer membership and hosted file | **REJECT** |
| expo-examples | not counted | Catalogue of Stripe, Clerk, Supabase and similar | **REJECT** |

expo-design-system has "adopt before you build", one token source, and an audit with escapes per 100 lines plus a component completeness table. The skills call `npx --yes @expo/agent-cli@latest` throughout: an unpinned download that breaks our rules. Replace with the project's own `expo`. Whether that CLI needs an account was not verified. Excludes React Native without Expo. No testing or accessibility skill.

`callstackincubator/agent-skills`: `59e9d17446a248b21d86f078fcd0bd2d36db1ca4` (2026-10-08), MIT, 1,760 stars.

| Skill | Tok SKILL / refs | Local or hosted | Verdict |
|---|---|---|---|
| react-native-testing (vendored) | 1.8k / 11.5k | Local; upstream repo is MIT | **ADAPT** |
| react-native-best-practices | 3.1k / 44.9k | Local, strip App Store Connect and Emerge size sections | ADAPT, performance only |
| react-navigation | 0.9k / 19.2k | Local; version 7 only | REFERENCE |
| upgrading-react-native | 1.1k / 4.8k | Local (scan) | REFERENCE |
| agent-device, dogfood (vendored) | not counted | Local tool, upstream MIT; not read in depth | REFERENCE |

The vendored directories carry no license file; `callstack/react-native-testing-library` and `callstack/agent-device` are MIT by API.

### 5.7 SwiftUI

**No official Apple SwiftUI skill found.** Apple does publish other skills: a code search returned 34 SKILL.md files in its organisation, for Metal, game porting, Core AI, foundation models and containers. None covers SwiftUI app UI.

All rows need macOS and Xcode to build or test. On Windows or Linux those gates can only report `not-run`.

| Source | Tok SKILL / refs | Local or hosted | Verdict |
|---|---|---|---|
| **twostraws/SwiftUI-Agent-Skill** `swiftui-pro/SKILL.md` (`f2920b63995263f57b3e198674e89a602efba6d2`, MIT, 6,838 stars) | 1.5k / 15.7k | Local | **ADAPT** |
| AvdLee/SwiftUI-Agent-Skill `skills/swiftui-expert-skill` (`5d05fea14f6a570b347ff20326a874ed8e4e5c0b`, MIT, 4,003 stars) | 3.2k / 100k | Local; remove promotion of the author's RocketTrace app | REFERENCE |
| dadederk/iOS-Accessibility-Agent-Skill `ios-accessibility` (`dcc3a36ce1d0099341d545c1af4eb5a8c989bf66`, MIT, 179 stars, last push 2026-03-09) | 2.5k / 43.4k | Local | ADAPT facts, after checking against Apple docs |

twostraws reports by file, line, rule, before and after. It assumes iOS 27 but respects the deployment target. dadederk separates what automation can and cannot do and lists good anti-patterns; I read its start and the testing headings only.

`openai/plugins` (`e9ae26d8`): plugin manifests declare MIT, no root license file. `build-web-apps/skills/frontend-testing-debugging` routes to OpenAI's Browser plugin first: **REJECT**, external product. The `build-ios-apps` skills were not read.

### 5.8 Avalonia

**No official Avalonia app-development skill found.** Five SKILL.md files exist in `AvaloniaUI/avalonia-docs`, all for writing that documentation site.

| Source | Size | Local or hosted | Verdict |
|---|---|---|---|
| **linuxdevel/Avalonia-skills** (`fe2ab35273dccb7e81da0e0bb3c4cd02d0a16c84`, 2026-11-06, MIT, 69 stars, one maintainer) | 38 skills, ~110k tok | Local, strip the optional Context7 lookup and `curl \| bash` installer | ADAPT facts after checking against avalonia-docs |
| wieslawsoltes/development-plugin-for-avalonia (`95cccf7118f42d9e7fbd479ccedeb3b012f4d421`, MIT, 94 stars, last push 2026-03-27) | 19 skills | Local core (scan: 12 Azure mentions, probably deployment; strip) | REFERENCE |

linuxdevel labels 11.3, 12.0 and 12.1 differences, has a headless-testing skill, and maps WCAG 2.2 AA to `AutomationProperties`. Its keyboard-navigation mode table looks doubtful; check it. Headless screenshots need Skia with `UseHeadlessDrawing=false` and `CaptureRenderedFrame()`. `VerifyTests/Verify.Avalonia` (MIT, 46 stars) does snapshot tests.

## 6. Scores (1-5, judgment)

Cov = coverage of our target, Meth = method, Out = output, Mnt = maintenance, Lic = license clarity, Sec = security, CC = Claude Code fit, Auto = autonomy, Tok = token economy.

| Candidate | Cov | Meth | Out | Mnt | Lic | Sec | CC | Auto | Tok | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| playwright-cli | 4 | 4 | 3 | 5 | 5 | 3 | 5 | 3 | 3 | ADAPT parts |
| playwright-component-testing | 4 | 4 | 4 | 5 | 5 | 4 | 5 | 4 | 3 | ADAPT |
| playwright-trace | 3 | 4 | 4 | 5 | 5 | 4 | 5 | 4 | 5 | ADAPT |
| Playwright healer agent | 2 | 1 | 2 | 5 | 5 | 2 | 5 | 2 | 4 | REJECT |
| axe-core as dependency | 3 | 5 | 5 | 5 | 4 | 5 | 4 | 5 | 5 | OPTIONAL-INTEGRATION |
| webapp-testing | 2 | 2 | 1 | 3 | 4 | 2 | 4 | 3 | 5 | REFERENCE |
| dotnet/skills MAUI | 3 | 5 | 4 | 5 | 5 | 5 | 5 | 4 | 3 | ADAPT |
| maui-labs MAUI | 4 | 4 | 3 | 4 | 5 | 4 | 5 | 4 | 5 | ADAPT |
| maui-labs DevFlow | 3 | 4 | 3 | 4 | 5 | 3 | 5 | 3 | 4 | OPTIONAL-INTEGRATION |
| maui upgrade-to-11 | 1 | 4 | 4 | 5 | 5 | 5 | 4 | 4 | 4 | REFERENCE |
| winui-ui-testing | 4 | 5 | 5 | 5 | 5 | 3 | 5 | 4 | 3 | OPTIONAL-INTEGRATION |
| managedcode wpf | 3 | 3 | 3 | 4 | 5 | 4 | 4 | 4 | 3 | REFERENCE |
| next-dev-loop | 4 | 5 | 4 | 5 | 5 | 3 | 5 | 3 | 4 | OPTIONAL-INTEGRATION |
| next-bundle-optimizer | 2 | 5 | 5 | 5 | 5 | 4 | 5 | 4 | 3 | ADAPT method |
| flutter/agent-plugins | 3 | 3 | 3 | 5 | 5 | 4 | 5 | 4 | 5 | ADAPT |
| android testing-setup | 4 | 5 | 4 | 5 | 5 | 3 | 4 | 2 | 3 | ADAPT |
| android adaptive | 3 | 4 | 4 | 5 | 5 | 4 | 4 | 4 | 2 | ADAPT |
| android-cli | 3 | 4 | 3 | 5 | 4 | 2 | 4 | 4 | 2 | OPTIONAL-INTEGRATION |
| expo-design-system | 4 | 5 | 5 | 5 | 5 | 3 | 5 | 4 | 3 | ADAPT |
| expo-native-ui | 3 | 4 | 3 | 5 | 5 | 2 | 5 | 3 | 3 | ADAPT |
| react-native-testing | 4 | 4 | 3 | 4 | 4 | 5 | 5 | 4 | 3 | ADAPT |
| react-native-best-practices | 2 | 5 | 4 | 4 | 5 | 4 | 5 | 4 | 2 | ADAPT, performance |
| swiftui-pro | 4 | 4 | 5 | 4 | 5 | 5 | 5 | 4 | 4 | ADAPT |
| swiftui-expert-skill | 4 | 4 | 4 | 4 | 5 | 3 | 4 | 3 | 1 | REFERENCE |
| ios-accessibility | 4 | 4 | 3 | 2 | 5 | 5 | 4 | 3 | 2 | ADAPT facts |
| linuxdevel Avalonia | 5 | 4 | 3 | 3 | 5 | 3 | 5 | 4 | 3 | ADAPT facts |

Reasons for 2 or below:
- Healer: coverage 2, it only repairs tests; method 1 and autonomy 2, it bends tests until they pass; output 2, no failure record; security 2, broad tools and no question.
- webapp-testing: coverage and output, screenshots and logs only; method, advises waits Playwright warns against; security, shell strings and "do not read the source".
- upgrade-to-11: one upgrade only. next-bundle-optimizer and react-native-best-practices: performance only.
- testing-setup autonomy: asks questions and installs frameworks. android-cli security: `curl | bash` install.
- expo-native-ui security: unpinned `npx --yes ...@latest`.
- Token economy: adaptive, android-cli, react-native-best-practices, swiftui-expert-skill and ios-accessibility are long; load selected references only.
- ios-accessibility maintenance: no push since March 2026.

## 7. Conclusion per target

| Target | Best source | Runner-up | We must write |
|---|---|---|---|
| **ux-verification** | The project's own Playwright: test runner, JSON reporter, trace CLI | next-dev-loop's four-way check (web); winui-ui-testing's evidence shape (native) | Evidence schema, gate evaluator, missing-tool report, baseline approval, comparison with the design artifact |
| **accessibility-review** | axe-core through the project's `@axe-core/playwright`, five tags | Playwright aria snapshots and accessibility docs; Axe.Windows for Windows desktop | WCAG 2.2 matrix (automated, scripted, manual), procedures for the five 2.2 criteria axe lacks, `incomplete` handling, native checks |
| **frontend-testing** | playwright-component-testing plus Playwright test-generation plan format | android testing-setup matrix; react-native-testing | Choice of test level, contract tests, native adapter table, rules against weakening tests |
| **.NET MAUI** | dotnet/maui-labs with dotnet/skills | davidortinau/maui-skills | Detection, version matrix, device UI tests, token translation, accessibility verification |
| **WPF** | None official. Verification: winui-ui-testing; Axe.Windows and FlaUI as libraries | managedcode `wpf` | The whole profile, from dotnet/docs-desktop |
| **Avalonia** | linuxdevel/Avalonia-skills, checked against docs | wieslawsoltes plugin | Most of the profile, from avalonia-docs, including headless tests |
| **React Native** | expo-design-system and expo-native-ui (Expo); callstack testing and performance | callstack react-navigation | Projects without Expo, accessibility, local end-to-end tests, state management |
| **Flutter** | flutter/agent-plugins | dart-lang/skills (same dart skills) | Semantics and accessibility, golden tests, ThemeExtension tokens, state management |
| **SwiftUI** | twostraws swiftui-pro | AvdLee; dadederk for accessibility | Detection, build and test commands, `not-run` off macOS, UI audits, from Apple docs |
| **Jetpack Compose** | android/skills | Meet-Miyani/compose-skill (unread) | State hoisting, theming, semantics: the basics Google leaves out |
| **Next.js** | Docs in `node_modules/next/dist/docs/` plus next-dev-loop | React practices from vercel-labs/agent-skills (another worker's topic) | Detection, version gating, server and client boundaries |

## 8. Not verified

- No tool was run, so runtime behaviour is inferred from source and docs.
- First Playwright version with `trace --json`.
- License of the `android` CLI binary; whether `@expo/agent-cli` needs an account.
- Whether `winapp ui` works with Avalonia.
- Avalonia, SwiftUI and iOS accessibility facts against official docs.
- `performAccessibilityAudit` (Apple) and Compose accessibility-check APIs: neither appeared in the skills searched; I know the first only from memory.
- Contents of: christian289 WPF pack, davidortinau skills, compose-skill, most of ios-accessibility, openai `build-ios-apps`, `microsoft/skills`.
- Skills marked "scan" were not read in full.
- "None found" for official WPF, SwiftUI and Avalonia skills means search found none, not proof that none exists.
