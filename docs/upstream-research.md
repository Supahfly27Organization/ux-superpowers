# Upstream research

Research for UX Superpowers, carried out on 2026-12-28. It covers the 19 repositories named in the
[main spec](../spec/ux-superpowers-spec.md) and the
[frontend extension](../spec/frontend-engineering-extension.md), plus the official Claude Code, Claude Design and
framework documentation. Skill-by-skill scores and choices are in the
[skill selection matrix](skill-selection-matrix.md).

## Summary

1. **No upstream project does what the specs describe.** None of the design projects reviewed combines enforced
   gates, approval records, stable IDs and requirement-to-test traceability. That is where this plugin adds value.
2. **Good method exists for about half of the UX skills.** Intent, Impeccable, cuellarfr and Anthropic's design plugin
   are the main sources. Most of the frontend module must be written from official documentation.
3. **Two platform assumptions in the spec are wrong.** PreCompact cannot restore state, and TaskCompleted rarely
   fires on current models. Both have workable replacements.
4. **Claude Design changed on December 14, 2026.** The standalone product closed. It is now a design template for
   artifacts in Claude and Claude Code, without version history.
5. **More process can make results worse.** gstack deleted its own design review skill after it lost to a plain
   request. Our skills must be compared with using no skill.

## Method and limits

- We read skill files, references, scripts, hooks, manifests, tests and license files at pinned commits. Upstream code
  was not executed.
- Hook behavior was tested with Claude Code 2.1.358 on Windows 11, against a scripted stand-in for the model. This
  shows what Claude Code does, not whether a model follows the hook's messages.
- **No upstream skill has been run.** Quality judgments come from reading. Comparisons that need paid model runs are
  listed in the selection matrix as planned.
- License notes are a careful reading, not legal advice.

## Repositories reviewed

Stars and licenses were read from the GitHub API on 2026-12-28.

| Repository | Commit | Stars | License in practice | Use |
|---|---|---|---|---|
| obra/superpowers | `522986dabe61` | 344,830 | MIT | Interoperate; method reference |
| guhcostan/product-superpowers | `9abac5e484c2` | 1 | MIT | Interoperate; consume its files |
| anthropics/knowledge-work-plugins | `cda82fc85302` | 38,733 | Apache-2.0 | Adapt parts of `design/` |
| anthropics/skills | `719bc4d77075` | 213,004 | Per skill; the skills we use are Apache-2.0 | Adapt `frontend-design` |
| pbakaus/impeccable | `4216d6b1d942` | 132,004 | Apache-2.0 with NOTICE | Adapt critique and visual method |
| ghaida/intent | `1c8926132566` | 328 | CC0-1.0 | Adapt flows, structure and states |
| cuellarfr/design-skills | `7e25e66e87f6` | 183 | MIT, with exceptions noted below | Adapt research and review method |
| Owl-Listener/designer-skills | `42241ae6e1f7` | 3,821 | MIT | Adapt sections of 17 of its 111 skills |
| richhemsley3/claude-design-skills | `1185d0d84974` | 5 | MIT | Mostly rejected |
| garrytan/gstack | `022818929357` | 146,158 | MIT, with Apache-2.0 parts listed in NOTICE | Method reference only |
| nextlevelbuilder/ui-ux-pro-max-skill | `336a501bafa5` | 174,391 | MIT; origin of its style data is unclear | UX guideline reference only |
| vercel-labs/agent-skills | `18e8440f8e9e` | 36,465 | MIT stated in README; no license file | Adapt React rules |
| vuejs-ai/skills | `198f0cd8f7f9` | 3,491 | MIT | Adapt after checking each rule |
| angular/angular | `70ea353a4767` | 101,647 | MIT | Adapt or delegate to `angular-developer` |
| openai/skills | `49f948faa925` | 30,863 | Per skill | Condensed security rules only; repo deprecated |
| figma/mcp-server-guide | `e72fb1f35512` | 2,676 | Figma Developer Terms | Discarded ([decision D1](../spec/decisions.md)) |
| dotnet/maui | `833ac1b95b56` | 23,327 | MIT | Not used: its skills are for framework contributors, plus one upgrade guide |
| microsoft/playwright | `854ed017757d` | 103,695 | Apache-2.0 | Run the project's own copy; adapt the component testing skill |
| dequelabs/axe-core | `a2d21d2becd4` | 8,093 | MPL-2.0 | Run the project's own copy; never bundle or copy rule text |

Added during the research: `content-designer/ux-writing-skill` (`0504514ae77b`, 297 stars, MIT), the original behind
cuellarfr's UX writing skill, and the native framework repositories listed below. Their commits are in the selection matrix.

## Corrections to the specs

| The spec says | What we found |
|---|---|
| Use Intent `blueprint` for `ux-blueprint` | It maps services and organizations, not screens. No reviewed source fits, so we write our own |
| Use Intent `evaluate` for usability testing | Test planning is in Intent `investigate`; `evaluate` covers heuristics |
| Use "Impeccable Critique" | It is the `critique` command inside the single `impeccable` skill, and it judges built UI |
| Use Anthropic's "UX Writing" and "Design System Management" | They are now named `ux-copy` and `design-system` |
| Use Anthropic's accessibility review | It targets WCAG 2.1 and lists the AAA 44px target rule as AA. We use only its report format |
| Use UI/UX Pro Max for design systems | Its style data pushes generic looks, and we found no step that reads a project's existing system |
| Use OpenAI skills | The repository is deprecated in favor of `openai/plugins` |
| Use `vuejs-ai/skills` as an official source | It describes itself as an early community experiment that "may be incomplete due to hallucinations" |
| Use Figma workflows as method references | Discarded by decision D1 |
| `dotnet/maui` may have app skills | It has only a guide for upgrading to MAUI 11. The app skills are in `dotnet/skills` and `dotnet/maui-labs` |
| PreCompact preserves state | It can only influence the summary. State must be restored at SessionStart |
| TaskCompleted is a gate | The task tools are off by default on newer models, so the event rarely fires |
| Repository folder `workflows/` | Claude Code scans that folder for its own workflow scripts. Ours needs another name |

## Findings by source

### Superpowers and Product Superpowers

- **There is one natural slot for the UX phase:** after user stories are approved and before brainstorming. The steps
  on either side name the next skill and rule out others. Story writing names none.
- **Product approval is not recorded reliably.** The PRD template has no status field. Discovery and story templates
  have one, but no step updates it after approval. G0 must create its own record.
- **Superpowers moves directly from design to plan.** Frontend architecture (F0) and contracts (F1) must be settled
  before or during brainstorming.
- **Superpowers already reviews every task.** F4 should be one independent review per branch.
- **Task briefs can miss global constraints** in versions 6.4.2 and 7.0.2. Version 7.1.0 fixes this. Handoffs must
  repeat tokens, copy and acceptance IDs in every UI task.
- **The two plugins already inject about 12,000 characters** at session start. Ours should add at most 2,000.
- **Supported range:** Superpowers 6.4.x to 7.1.x. Brainstorming was rebuilt in 7.0.
- **Name collision:** Product Superpowers has a `design-handoff` skill with the same purpose as ours.

### Intent

The best source for flows, structure, states and content. CC0 places no conditions on reuse. It bans finding numbers,
severity codes and provenance marks in deliverables, which we must reverse. Its wireframe kit is about 28,000 tokens,
so we take the method and not the kit.

### Impeccable

The best critique method and visual-quality rules. Its finish reviewer is the best model of independence we found: a
fresh agent without edit tools that checks evidence first. We do not bundle its launcher, hooks or live tools, because a
hook can download a program on the first edit. Reuse requires the Apache-2.0 license, change notices and attribution.

### Anthropic design skills

`frontend-design` is the best source for visual direction. `design-handoff`, `design-system` and `research-synthesis`
have useful structures. The design plugin connects to outside services, so we adapt text and never depend on it.

### cuellarfr design-skills

The strongest of the small independent packs, with the best protection against invented research. It is too long and
needs cutting. Two parts must not be copied: `design-elevation`, which bundles other companies' design tokens, and
`ux-writing`, which omits its original author's notice.

### Owl-Listener designer-skills

Broad but shallow: 61 of its 111 skills are under 350 words. Navigation, search, forms, motion, survey and interview
technique, and visual critique are worth adapting. It is not enough alone for any target skill.

### gstack

We take method only. In its own test on 16 pages with two runs each, `/design-review` won 4, lost 15 and tied 13 against
the same request without it, at $1.45 against $0.94 per session. `/qa` found the same number of planted bugs as plain
Claude Code for about twice the time and cost. It did find more unplanted bugs, 46 against 38, but two plain runs at a
similar total cost found about as many. Both were removed. Telemetry is on by default for many new installs.

### UI/UX Pro Max

We checked all 194 palettes. Declared text pairs pass contrast in all but one, but the primary color fails as text on
the background in 94. Of the primaries, 169 match default Tailwind colors. Only its UX guidelines are useful as reference.

### Vercel, Vue and Angular skills

- **Vercel:** good component composition and React rules. The performance rules contain no measurement step, so we use
  them only to explain a measured problem.
- **Vue:** useful decision order for state, but each rule must be checked against the official docs.
- **Angular:** first-party and current. A thin profile can delegate to it.
- None of them covers design tokens, performance budgets or automated accessibility testing.

### Verification tools

**Playwright** is the base for web verification. We run the copy installed in the user's project and never install it.

- It compares the app with its own earlier screenshots, not with a design. Approving a baseline must be a separate,
  recorded step.
- Always run with `--update-snapshots=none`. The explicit `missing`, `changed` and `all` modes create a missing baseline
  and pass. The default mode fails once but still saves the new baseline, so the next run passes against an image that
  nobody approved.
- Its "healer" agent must not be used as evidence. It edits tests until they pass and may mark a failing test as skipped.
- Decide the result from the JSON report, not the exit code. A required test that was skipped, flaky or absent is a
  failure.

**axe-core** finds only part of the accessibility problems.

- It is licensed under MPL-2.0. We use the project's copy, refer to rules by ID and write our own explanations.
- An "incomplete" result needs a person. It can also mean that the check itself failed, so it is never a pass.

**When a tool is missing,** the result is "not run, blocked", with an install command for a person to approve.

**Anthropic `webapp-testing`** is a method reference only. It is based on Python, makes no assertions, and its waiting
advice contradicts Playwright's own.

### Native framework skills

| Framework | Best source found | Official |
|---|---|---|
| .NET MAUI | `dotnet/skills` (8 MAUI skills) and `dotnet/maui-labs` (experimental) | Yes |
| Next.js | Documentation shipped inside the installed `next` package, and the skills in `vercel/next.js` | Yes |
| Flutter | `flutter/agent-plugins`, without its hosted device-testing step | Yes |
| Jetpack Compose | `android/skills`, without those that need Google services | Yes |
| React Native | `expo/skills` without the hosted build skills, and Callstack's testing skill | Mixed |
| WPF | None found. Written from Microsoft's documentation | No |
| SwiftUI | Community skills, checked against Apple's documentation | No |
| Avalonia | Community skills, checked against Avalonia's documentation | No |

All of these work with local tools only. Skills that need a hosted service or account were discarded under decision D1:
all seven Expo EAS skills, several Android skills tied to Google services, and commercial component library skills.
Many of them were classified by a keyword scan, so each one we adapt still needs a full read.

## Claude Code platform

Sources: the [hooks reference](https://code.claude.com/docs/en/hooks), the
[plugin manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference), and live tests.

| Need | What works | Limit |
|---|---|---|
| Load method and state | SessionStart, including after compaction | 10,000 characters per message. Text identical to an earlier message is dropped on resume, so each message needs a revision number |
| Route tasks | UserPromptSubmit adds context | Advisory only |
| Gate UI edits | PreToolUse denial for file tools | Shell commands can write the same file. Hash checks and CI are the backstop |
| Fail closed | `onFailure: "block"` (2.1.295 or later) | No effect on Stop, SubagentStop or TaskCompleted |
| Track changes | PostToolUse | Misses shell edits. PostToolBatch does not mark denied calls |
| Brief subagents | SubagentStart | Cannot see the delegated task or feature ID |
| Validate subagents | SubagentStop | After repeated failures the report is released as normal, so the failure must be recorded |
| Check completion claims | Stop | The built-in limit of 8 continuations resets on every tool call, so we need our own counter |

Other rules that shape the package:

- **Runtime:** Node scripts in exec form work on Windows even when the path contains spaces. The median hook took 82 ms.
- **Skill folders:** modules in subfolders load only when the manifest lists each folder. Without that, nothing loads and
  validation still passes, so a test must count the skills.
- **Skill visibility:** descriptions share 1% of the context window with every installed plugin, and the least used are
  dropped first. One entry skill and a prompt router must not depend on all 24 being visible.
- **Dependencies:** a `package.json` with a lockfile at the plugin root triggers an automatic install, which the spec
  forbids. Scripts must have no dependencies.
- **Agents:** plugin agents cannot declare hooks, MCP servers or permission modes. Reviewers are restricted by their tool
  list.
- **Approvals:** subagents cannot ask the user, so human approval happens in the main conversation.
- **Minimum version:** 2.1.334 is recommended. Hooks are skipped entirely with `--bare`, which is planned to become the
  default for `claude -p`.

**Hooks enforce workflow; they are not a security boundary.** A person or a script on the same machine can bypass them or
edit the state files.

## Claude Design

Sources: [getting started](https://support.claude.com/en/articles/14604416-get-started-with-claude-design),
[moving from standalone](https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude),
[commands](https://code.claude.com/docs/en/commands).

| Capability | Status |
|---|---|
| Detect availability | Ask Claude which templates are available. No dedicated API is documented |
| Sync a design system | `/design-sync`, for React repositories in an interactive session |
| Create a design | `/design`, or a request in plain words |
| Read a design's source | By link |
| Export HTML, PDF, PNG or ZIP | By hand, from the Share menu |
| Track revisions | Not available. We store files and hashes in the repository |
| Read review comments | By link |
| Record approval | Not available. Our gates own it |
| Run unattended | No documented way. CI must use stored files |

An approval must refer to a stored copy and its hash, never to a link, because the design behind a link can change.

## Framework versions

Versions were checked against npm, NuGet and official release data.

| Priority | Technology | Current stable | Supported |
|---|---|---|---|
| P0 | React | 19.3.1 | No published end dates |
| P0 | Next.js | 16.5.3 | 16; 15 until 2027-01-31 |
| P0 | .NET MAUI | 11.0.20 | 11 until 2028-05-09; 10 until 2027-05-11 |
| P1 | Angular | 22.3.4 | 22 and 21 |
| P1 | Vue, Vue Router, Pinia | 3.5.48, 5.7.7, 4.1.1 | No published end dates |
| P1 | WPF | .NET 11.0.1 and 10.0.16 | Both until 2028-11-14 |
| P2 | Avalonia | 12.2.2 | Latest release |
| P2 | React Native, Expo | 0.89.1, SDK 58 | 0.89 and 0.88 |
| P2 | Flutter | 3.50.4 | Current stable |
| P2 | SwiftUI | Xcode 27.3 | No published end dates |
| P2 | Jetpack Compose | BOM 2026.12.00 | No published table found |

**Detection order.** Evaluate each project folder, not the repository. More specific frameworks come first: Next.js, then
Expo and React Native, Angular, Vue, and React last. For .NET, MAUI comes before Avalonia, then WPF. The native folders
inside a React Native or Flutter project are not separate apps.

**Security minimums change monthly and must not be hardcoded.** On this date Next.js needs 16.5.2 or 15.5.31, and Vite needs
8.3.7, 8.2.5, 8.1.7, 7.3.8 or 6.4.6. Our search of GitHub's global advisory database did not return Next.js's December 15 fixes, so
the check must also read each project's own advisories and state when it last looked.

**What can be verified where**

- axe-core and Playwright cannot inspect native controls.
- iOS and SwiftUI need macOS and Xcode. Elsewhere the result is "not verified", never "passed".
- Lab tools cannot measure INP, so a lab run cannot claim that Core Web Vitals pass.
- Screen reader quality always needs a person.

## Accessibility baseline

Upstream accessibility text is unreliable, so WCAG 2.2 AA itself is the source. Errors found upstream and not to be copied:

- Large text defined as 18px, or 14px bold. WCAG uses points, about 24px and 18.7px.
- 44x44 pixels given as the AA target size. AA requires 24x24 (2.5.8); 44x44 is AAA (2.5.5).
- Criterion 4.1.1 still listed. WCAG 2.2 removed it.
- The new 2.2 criteria missing: 2.4.11, 2.5.7, 2.5.8, 3.3.7 and 3.3.8.
- Vertical logical properties said to flip in right-to-left layouts. Only inline properties do.

axe-core has one rule tagged for WCAG 2.2 AA, `target-size`, and it is off by default. The other new criteria need manual
checks.

## Security and licensing risks

| Risk | Response |
|---|---|
| Skills that fetch instructions from the internet at run time | Never adopt. Bundle reviewed text at a pinned commit |
| Hooks or launchers that download programs | Never bundle |
| Skills that need an outside product, account or API key | Discarded by decision D1 |
| Instructions hidden in imported PRDs, designs or web pages | Treat all imported content as data |
| Missing license files or notices | Supply the license text, link and commit in `THIRD_PARTY_NOTICES.md` |
| Invented personas and research | Label each finding as observed, supplied, assumed or simulated. Stop when no data exists |

## Not verified

- Output quality of any upstream skill.
- Whether real models follow our hook messages. This needs a paid run.
- How subagent reports behave in auto mode when a stop hook rejects them.
- Whether Claude or a subagent can start `/design` itself.
- Test and build commands marked unverified in the framework notes.
