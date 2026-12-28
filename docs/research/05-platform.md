# 05 - Claude Code platform contract for `ux-superpowers`

Sources: `scratchpad/docs/*.md` (downloaded 2026-12-28). `file:line` refers to those files. Installed CLI 2.1.358, Node 22.19.0, git 2.51.0.windows.1 (versions checked).
**Nothing here was live-tested.** Everything is documentation reading; items marked [J] are my judgment, [X] need an experiment.
Spec refs: `spec/ux-superpowers-spec.md` = UX, `spec/frontend-engineering-extension.md` = FE.

## 0. Answers to the critical questions

| Question | Answer | Source |
|-|-|-|
| Can PreCompact inject context? | No. Its stdout (exit 0) becomes *instructions for the compaction summary*, cut at 10,000 chars. `systemMessage` and `continue` are discarded. Exit 2 / `decision:"block"` stops compaction, and on context-limit recovery the request then fails. Restore in SessionStart, matcher `compact`. | hooks.md:3720-3754; hooks-guide.md:324-346 |
| Can SubagentStart inject context? | Yes, `additionalContext`. It cannot block. Input has only `agent_id` and `agent_type`, not the delegation prompt. | hooks.md:2923-2963 |
| Can Stop / SubagentStop block? | Yes: exit 2, `decision:"block"` + `reason`, or `hookSpecificOutput.additionalContext`. | hooks.md:2965-3004, 3119-3225 |
| Loop protection? | `stop_hook_active` in input, plus a cap of 8 consecutive continuations (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`). The Stop count **resets each time Claude calls a tool**, so it does not bound a gate that provokes work. Keep our own persisted counter. | hooks.md:3133; cap added 2.1.143 (changelog.md:12198); SubagentStop shares the cap in the handback case (changelog.md:308) |
| What identifies the agent? | `agent_id` and `agent_type` on hook inputs fired inside a subagent (2.1.69+). Main thread has no `agent_id`. Plugin agents appear as `ux-superpowers:<name>`. A resumed agent keeps its id. | hooks.md:298, 812-832; changelog.md:14499; sub-agents.md:1192 |
| Which tools can write files? | Write, Edit, NotebookEdit, Bash, PowerShell, Monitor (runs commands), REPL (Code Mode), any MCP tool; also skill-injected `!` commands (no PreToolUse) and processes outside Claude. | tools-reference.md:25-86; hooks.md:1768 |
| Injected context limit? | 10,000 chars per string, per hook. Over it: saved to a file with a 2,000-char preview, and Claude is not told to read the file. | hooks.md:1189-1193 |

## 1. Events

### 1.1 Common contract
- Matcher: empty/`*`/omitted = all. Only letters, digits, `_ - space , |` = exact list. Any other character makes it an **unanchored JS regex** (hooks.md:317-398). So `Write|Edit|mcp__.*` is a regex; anchor it.
- No matcher support (silently ignored): UserPromptSubmit, PostToolBatch, Stop, TaskCreated, TaskCompleted, WorktreeCreate/Remove (hooks.md:398).
- Common input: session_id, prompt_id, transcript_path (lags), cwd, scratchpad_dir (2.1.257+), permission_mode, effort, model and context_window (2.1.345+), hook_event_name, agent_id, agent_type (hooks.md:812-832).
- Exit 0 = parse stdout; stdout must be exactly one JSON object to count as JSON (hooks.md:900-904). Exit 2 = block where the event can block. Any other code = non-blocking error unless `onFailure:"block"` (hooks.md:868-974).
- Trap: on Stop, SubagentStop, TaskCompleted, TeammateIdle and a *plugin's* UserPromptSubmit, exit 2 with blank stdout and stderr containing "No such file"/"can't open" is non-blocking (hooks.md:890). **Always return JSON and exit 0.**
- Default timeouts: command/http/mcp_tool 600 s; UserPromptSubmit 30 s; prompt 30 s; agent 60 s; SessionEnd shares 1.5 s and a plugin timeout does not raise it (hooks.md:976-992, 4051). A timed-out PreToolUse hook **does not block** unless `onFailure:"block"` (hooks.md:992).
- Misplaced fields (e.g. top-level `permissionDecision`) are ignored silently; visible only under `--debug` as `Hook JSON output had unrecognized keys` (hooks-guide.md:1060-1103).
- Write injected context as factual statements; imperative system-like text can trip injection defenses (hooks.md:1310).

### 1.2 Per event

| Event | Matcher | Event-specific input | Output that works | Block? | Since |
|-|-|-|-|-|-|
| SessionStart (1395-1549) | startup, resume, clear, compact, fork | source, model?, agent_type?, session_title? | additionalContext, initialUserMessage, sessionTitle, watchPaths, reloadSkills (2.1.152); plain stdout is context | No | plugin hook skipped on late load fixed 2.1.334 (changelog:1994) |
| UserPromptSubmit (1630-1716) | none | prompt, session_title, attachments (2.1.348+) | decision/reason, additionalContext, sessionTitle, suppressOriginalPrompt. Cannot rewrite the prompt (1342) | Yes | not stated |
| UserPromptExpansion (1718-1766) | command name | expansion_type, command_name, command_args, command_source, prompt | block, additionalContext | Yes | not found |
| PreToolUse (1978-2282) | tool name | tool_name, tool_input, tool_use_id, mcp_server (2.1.274+) | hookSpecificOutput {permissionDecision allow/deny/ask/defer, permissionDecisionReason, updatedInput, additionalContext} | Yes | - |
| PostToolUse (2533-2622) | tool name | tool_input, tool_response, tool_use_id, duration_ms | decision block = feedback only (tool already ran), additionalContext, updatedToolOutput | No undo | - |
| PostToolBatch (2717-2772) | none | tool_calls[] {tool_name, tool_input, tool_use_id, tool_response} | additionalContext, decision block (stops the loop) | Loop only | not found |
| SubagentStart (2923-2963) | agent type | agent_id, agent_type | additionalContext | No | 2.0.43 |
| SubagentStop (2965-3004) | agent type | stop_hook_active, agent_id, agent_type, agent_transcript_path, last_assistant_message, background_tasks, session_crons | decision/reason, additionalContext (2.1.163) | Yes | per-agent matcher leak fixed 2.1.275; repeat firing fixed 2.1.311 |
| TaskCreated (3006-3044) | none | task_id, task_subject, ... | exit 2 / block | Yes | 2.1.84 |
| TaskCompleted (3061-3101) | none | task_id, task_subject, task_description?, teammate_name?, agent_id (2.1.290+) | exit 2 / block | Yes | 2.1.33 |
| Stop (3119-3225) | none | stop_hook_active, last_assistant_message, background_tasks[], session_crons[] (2.1.145) | decision/reason, additionalContext | Yes | - |
| PreCompact (3720-3754) | manual, auto | trigger, custom_instructions | stdout = summary instructions | Yes (2.1.105); do not use | agent_id in subagent compaction 2.1.323 |
| PostCompact (3756-3782) | manual, auto | trigger, compact_summary | none reaches Claude | No | 2.1.76 |
| SessionEnd (4017-4060) | reason | reason | none | No | - |
| FileChanged (3522-3597) | watched file names, or SessionStart `watchPaths` | file_path, event | watchPaths, systemMessage only | No | 2.1.83; several Windows/watchPaths fixes up to 2.1.353 |
| WorktreeCreate (3599-3667) | none | - | **replaces** git worktree creation | Yes | 2.1.50. Do not register |

Event notes that shape the design:
- **UserPromptSubmit** also fires for scheduled tasks, background-subagent reports and cross-session messages (1636-1641). The router must stay silent on those.
- A skill typed as `/skill` does not pass through PreToolUse matcher `Skill`; UserPromptExpansion covers it (1722).
- `tool_input.file_path` is absolute with backslashes on Windows; normalize (2005-2010).
- **SubagentHandback** (auto mode, 2.1.271+): the report is `tool_input.message` of that call; match PreToolUse on `SubagentHandback`. Denial is relayed up to three times, then the subagent ends with no report (2176, 2282).
  - *Docs conflict*: hooks.md:2981 says `last_assistant_message` is not the report. changelog.md:308 (2.1.353) says SubagentStop can now block that subagent and the field holds the report. 2.1.354 reverted only the separate `StructuredOutput` half (changelog.md:80). [X]
- SubagentStop with an empty/`*` matcher also fires for internal agents (2977-2979). Use `^ux-superpowers:`.
- **TaskCompleted rarely fires.** Task tools are offered by default only on older models (through Opus 4.7, Sonnet 4.6, Haiku 4.5) and some background/cloud sessions; elsewhere needs `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` (tools-reference.md:631-661; changelog.md:8507, 9778).
- PostToolUse hooks run concurrently for parallel calls (2719), so state writes race. PostToolBatch fires once per batch.
- PostToolUse on `Edit|Write` does not see Bash changes (2543). `tool_response.bashEditDiff` (2.1.269+) is best effort and "to find what to review, not to enforce a policy" (2039-2057); 2.1.330 skips it more often on self-hosted runners.
- PreCompact and post-compaction SessionStart also fire **inside subagents** (changelog.md:4221). Check `agent_id` before restoring main-thread state.
- Stop does not fire on user interrupt or API error (separate Interrupt / StopFailure events).

## 2. Cross-platform command hooks

- **Exec form** (`args` present, 2.1.139+): resolved on PATH, no shell, placeholders substituted as plain strings, no quoting. Windows needs a real `.exe`; `.cmd`/`.bat` cannot be spawned. Docs: node + script path "works on every platform because node.exe is a real binary" (hooks.md:521-560, 531).
- **Shell form**: `sh -c`, Git Bash on Windows, PowerShell if Git Bash is absent. `shell: "bash"|"powershell"`; ignored with `args` (512-519, 527). Profile output can corrupt the JSON (hooks-guide.md:1060-1103). Avoid.
- `${user_config.X}` only in exec form; scripts can read `CLAUDE_PLUGIN_OPTION_<KEY>` (554-556; enforced 2.1.207).
- `if`: one permission rule, tool events only; on any other event the hook **never runs**. Best effort: "use the permission system rather than a hook to enforce" (482-506). Edit and Write need two handlers (hooks-guide.md:795). [J] Filter inside the script instead.
- Paths: exec-form values keep backslashes on Windows; Git Bash hooks get forward slashes (plugins_troubleshooting.md:1022-1029).
- `CLAUDE_PROJECT_DIR` stays at the session start directory; input `cwd` follows Claude into a worktree (hooks.md:683-684). Resolve the project from `cwd`.

**Fail open or closed** (hooks.md:1024-1103):

| Failure | Default | With `onFailure:"block"` (2.1.295+) |
|-|-|-|
| node not on PATH, script missing, crash (exit 1), timeout, invalid output | action proceeds | same effect as exit 2 |
| Same, on Stop / SubagentStop / TaskCompleted / TeammateIdle, or async hooks | proceeds | **no effect, still proceeds** |
| Windows without Git Bash, shell-form PreToolUse, `onFailure` unset | can block | n/a (exec form unaffected) |

Recommended fragment [J, untested]:

```json
{
  "description": "UX Superpowers workflow gates",
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit|NotebookEdit",
        "hooks": [{
          "type": "command",
          "command": "node",
          "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/hook.mjs", "pre-write"],
          "timeout": 10,
          "onFailure": "block"
        }]
      },
      {
        "matcher": "^(Bash|PowerShell|Monitor)$|^mcp__",
        "hooks": [{
          "type": "command",
          "command": "node",
          "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/hook.mjs", "pre-shell"],
          "timeout": 10
        }]
      }
    ]
  }
}
```
Trade-off: Node is not guaranteed on a Claude Code machine. With `onFailure:"block"`, missing Node blocks every Write/Edit in **every** project while the plugin is enabled. That is the correct fail-closed gate only if Node is a stated prerequisite. The shell/MCP handler fails open for that reason; its check is best effort anyway. The script must exit 0 immediately when the project has no UX state.

## 3. Ordering and merging

- All matching hooks run in **parallel**; no order guarantee (hooks.md:470). The same handler in several settings files runs once; a plugin's copy stays separate (472).
- Precedence: **deny > defer > ask > allow** (2224). A deny does not undo other hooks' side effects (hooks-guide.md:529-559).
- Several `updatedInput` values are not merged and no winner is guaranteed (hooks-guide.md:984). It replaces the whole input, is schema-validated since 2.1.300, and in auto mode may be denied without `permissionDecision` (2256). **Do not use it.**
- `deny` holds in every mode including bypassPermissions; hook `allow` does not override deny rules (hooks-guide.md:988-1006).
- On personal setups a **mod** (hooks module) can approve a call that a PreToolUse hook blocked (hooks-guide.md:988-1006; permissions.md:705-735).
- Two enabled plugins with the same manifest name: only one registers its hooks (plugins_loading.md, "Hooks when two enabled plugins share a name").
- [J] Hooks cannot depend on one another within an event. Put all checks for an event in one dispatcher that merges verdicts itself.

## 4. Manifest and layout

### 4.1 plugin.json (plugins_manifest-reference.md:132-168)
- Only `name` is required (kebab-case; `claude-`/`anthropic-` prefixes reserved, 178-187).
- Metadata: $schema, displayName, version, description, author, homepage, repository, license, keywords, metadata, defaultEnabled. Directory listing: icon, documentationUrl, supportUrl, privacyPolicyUrl, termsOfServiceUrl.
- Behavior: `engines{"claude-code"}` (2.1.323+; 2.0.15-2.1.75 reject the manifest), `dependencies`, `network{hosts}` (2.1.328+, informational), `userConfig`, `types`, `channels`.
- Components: `skills` (adds to default), `hooks`/`mcpServers`/`lspServers` (merge), `commands`/`agents`/`outputStyles`/`workflows`/`experimental.{themes,monitors}` (replace default), `experimental.evals` (418-428). `agents` takes files, not directories.
- Unknown top-level keys are stripped with a warning; unknown keys inside userConfig/channels/lspServers/monitors stop the plugin loading (100-105). No plugin `settings` key was seen in this table.
- Paths start `./`, use forward slashes, no `..`; symlinked components are refused (changelog.md:9057).

### 4.2 Dependencies
- `dependencies` are **required**: missing or disabled means our plugin does not load. Cross-marketplace needs `allowCrossMarketplaceDependenciesOn` in the root marketplace or a prior user install (plugins_dependencies.md, "Depend on a plugin from another marketplace").
- **`optionalDependencies` exists since 2.1.331**: "plugins that install with the plugin listing them and can be disabled or uninstalled on their own" (changelog.md:2655; install fix 2.1.333, changelog.md:2393). It appears **nowhere else** in the downloaded docs: entry syntax, cross-marketplace behavior and older-CLI behavior are undocumented [X].
- [J] Detect Superpowers / Product Superpowers at runtime regardless, and treat `optionalDependencies` as an install convenience once tested.

### 4.3 userConfig (430-505)
Types string, number, boolean, directory, file; plus title, description, required, default, options (2.1.271+, older CLIs cannot load the plugin), multiple, sensitive, min, max.

### 4.4 State
- `CLAUDE_PLUGIN_ROOT` changes per version; never write there. `CLAUDE_PLUGIN_DATA` = `~/.claude/plugins/data/<id>/`, survives updates, deleted on uninstall (559-586). Neither is in Claude's Bash environment; write `${...}` in the skill body.
- [J] Approvals and artifacts belong in the **project** (reviewable, travel with the branch). Session counters, locks and caches belong in PLUGIN_DATA keyed by project path + session_id.
- Gitignored project state is not copied into worktrees without `.worktreeinclude` (worktrees.md:15).

### 4.5 Layout hazards
- **`workflows/` is the default scan directory for Claude Code Workflow `.js` files** (618-670). UX §13 uses it for our definitions: rename, e.g. `workflow-definitions/`.
- `evals/` is the default `claude plugin eval` directory; keep that format or set `experimental.evals`.
- A top-level `bin/` stops claude.ai/Cowork installs; a plugin-root CLAUDE.md is not loaded.
- **A `package.json` plus lockfile at plugin root makes Claude Code install Node dependencies automatically**, no opt-out (plugins_loading.md:277-338). Conflicts with UX:452. Ship zero-dependency scripts and no lockfile at plugin root.
- Monitors: not in `-p`, run unsandboxed (plugins_components.md:541-566). Not needed.

### 4.6 Versions and marketplace
- Version order: manifest > marketplace entry > commit SHA (plugins_loading.md:352-372). A set `version` pins users until bumped. Third-party auto-update is off by default (402-410). Dependency ranges resolve through `<plugin>--v<version>` tags.
- marketplace.json requires name, owner{name}, plugins; optional $schema, description, version, metadata, forceRemoveDeletedPlugins, allowCrossMarketplaceDependenciesOn, renames. Entry requires name and source; optional description, version, category, tags, strict, relevance, dependencies, engines, defaultEnabled, displayName, metadata, headers, headersHelper (plugins_marketplace-reference.md:65-107). Put `engines` in plugin.json.

### 4.7 Plugin agents may not declare
`permissionMode`, `hooks`, `mcpServers`, `initialPrompt` are ignored (plugins_components.md:308-316).

## 5. Skills

- Frontmatter (skills.md:419-440): name, description, when_to_use, argument-hint, arguments, disable-model-invocation, user-invocable, allowed-tools, disallowed-tools, model, effort, context, agent, background, hooks, paths, shell, metadata, license, compatibility.
- description + when_to_use cut at **1,536 chars** (422). Listing budget is **1% of the context window**, shared by all installed skills; names always stay, least-used descriptions drop first (1086-1094). Raising it is a user setting (`skillListingBudgetFraction`).
- Cost of 24 skills [J, chars/4]: 300-char descriptions = 7,200 chars, about 1.8k tokens; maximum length = 36,864 chars, about 9.2k. The 1% budget is about 2k tokens on a 200K window and 10k on 1M. Ten agent descriptions are extra. Target 250 chars or less; measure with `claude plugin details` (plugins_measure.md:30-73).
- `disable-model-invocation: true` removes the description from context, but also blocks preloading into subagents (426, 611; sub-agents.md:665).
- `user-invocable: false` hides from `/`. `allowed-tools` lasts one turn (643). Auto mode ignores approvals from skill/agent hooks (2.1.345). `context: fork` runs in the background unless `background: false` (832-896).
- Keep SKILL.md under 500 lines (577). After compaction the first 5,000 tokens of each invoked skill return, 25,000 total (635): put gates near the top.
- **Three modules**: documented route is the manifest `skills` array, each entry a directory of `<name>/SKILL.md`, e.g. `"skills": ["./modules/ux/skills/", "./modules/frontend/skills/"]`. Names stay in one flat `ux-superpowers:` namespace. Nested `skills/<module>/<name>/SKILL.md` without the key is not documented [X].

## 6. Agents

- Fields: sub-agents.md:298-318. Effective in plugins: name, description, model, effort, maxTurns, autoCompactWindow, tools, disallowedTools, skills, memory, background, omitClaudeMd, isolation, color, experimental.cacheTtl. Subfolders become part of the name.
- `disallowedTools` applies first; `Bash(git push *)` there removes **all** of Bash (478-522). A reviewer with Bash can still write files.
- `memory` adds Read, Write, Edit (702): no memory for reviewers.
- `skills` preloads full content, up to 32 (647-667).
- `isolation: worktree` branches from the **default branch, not HEAD** (315); `worktree.baseRef:"head"` is a user setting (worktrees.md:165). A reviewer there would miss the work under review.
- Subagents have no AskUserQuestion (453-462); run in the background by default (961); lose most other built-ins there (464-466). Every human approval must happen in the main thread.
- Recommended reviewer [J]: `tools: Read, Grep, Glob, Skill`; no Bash, Write, Edit, Agent, memory or isolation. The reviewer returns a verdict; the hook records it.

**Proving reviewer differs from author** [J]: hooks record `{session_id, agent_id|"main", agent_type, artifact path, content hash}` on Write/Edit, and the same identity from SubagentStop/SubagentHandback for a verdict. Accept a verdict only if agent_type is a reviewer type, the agent_id is not among the authors of that hash, and the hash is current. Limits: shell writes have no reliable author, and Claude can forge state files through Bash. This proves workflow separation, not tamper resistance.

## 7. eval and validate

- `claude plugin eval` needs 2.1.269+, git 2.31+ (plugin-evals.md:37-38).
- Case: `evals/<case>/prompt.md`, `graders/*.md`, optional case.yaml. Defaults: max_turns 10, timeout 300 s, runs 3 (583-600).
- Graders: regex, tool_used, tool_order, file_exists, llm, baseline. **No custom-code graders** (218, 642-651).
- Baseline: arms with/without the plugin and a delta (56-60, 233-253). `tool_used: Skill` is unscored in two-arm mode unless `arm: both`.
- State setup: `context.scaffold_script` (needs `--scaffold`), `history_file`, `add_dirs` (268-289, 608-616).
- **Bash/PowerShell grants need an OS sandbox; native Windows has none, so those runs are refused.** Use WSL2 or Linux CI (380-382). Write/Edit need `--allow-tools`.
- Isolation: no user settings, project `.claude/` or CLAUDE.md (542-553). Plugin hooks do load and run outside the sandbox (515, 531).
- Cost: cases x runs x 2, plus 3 judge calls per llm grader (54). Controls: `--max-cost-usd`, `--ablation none`, `-j` up to 8.
- Reports publish as a private artifact by default when signed in; pass `--no-publish` (488).
- CI exit codes 0/1/2/130/143 (434-467).
- `claude plugin validate`: `--strict`, `--json` (2.1.259+), `--profile directory` (2.1.305+); exit 0/1/2 (plugins_cli-reference.md:629-723). `claude plugin test` is for mods only.
- **Fit** [J]: hosts most of the 10 behavioral evals in UX §14 (routing, bypass attempts, backend-only bypass, blocked writes). Human-approval and multi-session flows need `history_file` or scaffolded state. State machine, hook contract, concurrency and loop tests stay in `node --test`, on a Windows/macOS/Linux matrix.
- **`--bare` runs no plugin hooks at all** and is stated to become the default for `-p` in a future release (headless.md:43-85). Scripted runs relying on gates must opt out of it.

## 8. Security

- "Command hooks execute shell commands with your full user permissions" (hooks.md:4641-4666). Plugin hooks and servers run outside the sandbox; permission rules cover Claude's tool calls, not plugin code (plugins_security.md:33-50).
- Even Bash permission rules are not a security boundary; `sh -c`, absolute paths and `git -C . push` evade them (permissions.md:304-316). Edit rules do not bind subprocesses or MCP servers (398-428).
- Gates vanish under: `disableAllHooks`, `allowManagedHooksOnly` (hooks.md:300-308, 792-800), `--safe-mode`, `--bare`, plugin disabled.
- `claude -p` treats the folder as trusted (hooks.md:4641-4666). Treat project state files as untrusted input: never execute or interpolate them.
- [J] Real enforcement for release/PR gates is a required CI check running the same validator plus branch protection.

## 9. The 20 spec hooks

| # | Spec hook | Event | Verdict | Constraint | Handler |
|-|-|-|-|-|-|
| 1 | ux-bootstrap | SessionStart | Yes | 10k chars; cannot block | A |
| 2 | ux-task-router | UserPromptSubmit | Yes, advisory | fires on automated turns; cannot rewrite the prompt | B |
| 3 | ux-implementation-gate | PreToolUse | Partial | reliable for Write/Edit/NotebookEdit; shell and MCP best effort | C |
| 4 | design-system-protection | PreToolUse | Partial | same | C |
| 5 | ux-release-gate | PreToolUse shell | Partial | command text is evadable; needs CI | D |
| 6 | ux-artifact-tracker | PostToolUse | Yes | concurrent; misses shell writes | E |
| 7 | ux-change-detector | PostToolUse | Partial | same; add FileChanged + hash check at gates | E |
| 8 | ux-agent-context | SubagentStart | Partial | text only; no prompt/feature id; cannot grant tools | F |
| 9 | ux-agent-validation | SubagentStop | Yes | plus SubagentHandback in auto mode; fails open on crash | G |
| 10 | ux-task-gate | TaskCompleted | Rarely fires | Task tools off on current models | H |
| 11 | ux-context-preservation | PreCompact | Not as specified | summary instructions only; restore in A | A (+ optional PreCompact) |
| 12 | ux-completion-gate | Stop | Yes | own counter; skip on pending approval/background tasks; fails open on crash | H |
| 13 | frontend-stack-discovery | SessionStart | Yes | cache; keep fast | A |
| 14 | approved-design-contract | PreToolUse | Partial | as 3 | C |
| 15 | component-compliance | PostToolUse | Yes, feedback | cannot undo | E |
| 16 | frontend-test-trigger | PostToolUse | Yes, as reminder | do not run suites synchronously | E |
| 17 | frontend-review-gate | SubagentStop | Yes | as 9 | G |
| 18 | frontend-acceptance-gate | TaskCompleted | Rarely fires | as 10 | H |
| 19 | frontend-completion-gate | Stop | Yes | as 12 | H |
| 20 | frontend-pr-gate | PreToolUse shell | Partial | as 5; `gh`, git, MCP and web routes differ | D |

Handlers, all through one `scripts/hook.mjs <mode>`:
- A SessionStart (all sources): short bootstrap + state restore + cached stack; returns `watchPaths`. Skip main-state restore when `agent_id` is set.
- B UserPromptSubmit: additionalContext only, never block, silent without a UX signal.
- C PreToolUse `Write|Edit|NotebookEdit`, `onFailure:"block"`.
- D PreToolUse shell + MCP, fail open.
- E PostToolBatch (one process per batch, avoids races) or PostToolUse with a lock file. FileChanged marks approvals stale, state only.
- F SubagentStart `^ux-superpowers:`.
- G SubagentStop `^ux-superpowers:` + PreToolUse `SubagentHandback` filtered on agent_type, sharing one bounded retry counter.
- H Stop + TaskCompleted, same evaluator. The state machine must not depend on TaskCompleted.
- Not registered: WorktreeCreate, PostCompact, SessionEnd, updatedInput. PreCompact optional, never blocking.

State is written **when it changes**, never first at PreCompact.

## 10. Live experiments needed
1. `optionalDependencies`: syntax, cross-marketplace, validate result, older CLIs.
2. Nested `skills/<module>/<name>/SKILL.md` without a manifest key.
3. SubagentStop + SubagentHandback on 2.1.358: does `last_assistant_message` hold the report; do both gates fire for one stop; are the counters shared.
4. `agent_id`/`agent_type` for forks, teammates and resumed reviewers.
5. PreCompact returning JSON: used verbatim as summary instructions or ignored.
6. Node start latency per hook on Windows; `onFailure:"block"` behavior and message with node missing.
7. PostToolBatch when a call in the batch is denied or fails; serialized `tool_response` content.
8. `bashEditDiff` in default permission mode on Windows/PowerShell.
9. `workflows/` holding non-`.js` files: ignored or an error (moot if renamed).
10. Eval on native Windows with only Write/Edit granted; loading Superpowers beside ours through `plugins:`.

## 11. Minimum version
**`"engines": {"claude-code": ">=2.1.334"}`** (2026-12-01) [J].
- 2.1.334: a plugin's SessionStart hook is no longer skipped when the plugin loads late (changelog.md:1994). hooks.md:1413 still warns a late-loading plugin can miss the first prompt, so gates must not depend on bootstrap having run. Bootstrap and compaction restore depend on it.
- Already covered: `onFailure` 2.1.295 (hard floor: without it gates fail open), SubagentStop repeat-firing fix 2.1.311, `engines` and agent ids in compaction hooks 2.1.323, `optionalDependencies` 2.1.331/333.
- Versions below 2.1.323 do not enforce `engines`, so document the floor too.
- Alternative `>=2.1.354` (2026-12-21) if SubagentStop alone must gate reviewers in auto mode (block fix 2.1.353). Not needed while G also denies `SubagentHandback`, documented from 2.1.271.
