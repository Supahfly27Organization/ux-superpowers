# 13 - Live hook experiments

Date 2026-12-28. Windows 11, Claude Code 2.1.358, Node 22.19.0, Git Bash. Files: `scratchpad/work-13/`.

## 0. Setup and its limits (read first)

- **No real model answered.** The first real run (`claude -p ... --model haiku`) stopped with `Invalid API key - Fix external API key`: the configured `ANTHROPIC_API_KEY` is rejected. Unsetting it would have switched to the claude.ai login, a different credential and bill, so that was not done. Real model runs: **1 attempted, 0 completed, $0** (budget 20).
- **All other runs used the real 2.1.358 CLI against a scripted Messages API on 127.0.0.1** (`mock.mjs`), with a dummy key and an empty `CLAUDE_CONFIG_DIR` in work-13. 29 such runs, no cost. The model's turns (tool calls, texts, token counts) were written by me; hooks, permissions, compaction, tool execution and request assembly are the real CLI.
- This proves what the harness does and what text reaches the model (read from the request bodies). It does **not** show whether a model obeys that text. A custom base URL can also change some behavior; one case was seen (auto mode, section 3).
- Command shape (`mrun.sh`): `claude -p <prompt> --model haiku --max-turns N --allowedTools <narrow> --plugin-dir <probe> --setting-sources project --strict-mcp-config --output-format stream-json --verbose --include-hook-events --debug-file <f>`
- **Limiting other plugins:** `--setting-sources project` leaves out user settings, and plugins enabled there did not load. This was seen in the real run too, with the normal config dir: the init message listed only the `--plugin-dir` plugins and `cc-plugin-*@builtin`. `--strict-mcp-config` gave `mcp: []`.
- Probe: `plugins dir/probe plug` (spaces on purpose), one Node script on 16 events, exec form:
  `{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/hook.mjs","all"],"timeout":20}`

Confidence: "high" = seen directly in CLI output, hook input or request body.

## 1. Exec form and latency

- `node` + `${CLAUDE_PLUGIN_ROOT}` works with spaces in the path. `argv[1]` arrived whole, with backslashes. Seen in the real run and all mock runs. Agrees with docs. High.
- `CLAUDE_PROJECT_DIR` is set in the hook environment. High.

| Measure | n | median | p90 | max |
|-|-|-|-|-|
| direct spawn, `node -e 0` | 30 | 39 ms | 43 | 45 |
| direct spawn, script reading stdin JSON | 30 | 50 ms | 51 | 52 |
| same through `bash.exe -c` | 30 | 85 ms | 89 | 97 |
| in Claude Code, `hook_started` to `hook_response` (probe also reads a behavior file and a log) | 271 | 82 ms | 106 | 386 (SessionStart) |

One machine, warm cache; up to six sessions ran at once during the in-CLI samples, so those are somewhat inflated.

## 2. PreToolUse

Runs m1, m2, f1, c3.

- **JSON deny works.** File not created; the tool result is an error whose text is `permissionDecisionReason`. High. Corrected in section 12: there is a short prefix.
- **A Bash redirect reaches the Bash matcher, not Write.** Input: `{"command":"echo viabash > blocked.txt","description":"redirect"}`. No file path field; the target is only in the command text.
  - `default` mode: refused by the permission system even with `--allowedTools "Bash(echo *)"`: `Output redirection to '...' needs approval`.
  - `acceptEdits` mode: **it ran and wrote the same file the Write deny had protected.** `bashEditDiff` was absent from `tool_response` in this one sample.
- **Failures** (exact text):

| Hook | onFailure | Result |
|-|-|-|
| script throws (exit 1) | block | blocked: `PreToolUse:Write hook error: [node ${CLAUDE_PLUGIN_ROOT}/scripts/crash.mjs]: failed; blocking because onFailure is "block"` + newline + full Node stack |
| script file missing | block | blocked, same prefix, then `Cannot find module '...'` |
| executable missing | block | blocked: `PreToolUse:Read hook error: [no-such-exe-xyz a]: failed; blocking because onFailure is "block"` + newline + `Error occurred while executing hook command: Executable not found in $PATH: "no-such-exe-xyz"` |
| timeout (2 s) | block | blocked: `PreToolUse:Edit hook error: [node -e ...]: timed out; blocking because onFailure is "block"` |
| executable missing | unset | **tool ran**; stream has a warning `A hook of the "failprobe" plugin gave no usable answer, so it didn't check this action.` (tag `hook_no_verdict`) |
| script throws | unset | **tool ran**; no such warning in the stream, only the hook_response with exit 1 |
| missing script on `Stop` | block | no effect, turn ended |

All agree with hooks.md:1024-1103. The message exposes our stack trace to the model, so catch errors inside the script and return a clean deny. High.

- **Path shape:** the scripted call used forward slashes. PreToolUse and PostToolUse `tool_input.file_path` arrived normalized with backslashes; **PostToolBatch `tool_input.file_path` kept the raw forward slashes**, as did `tool_response.filePath`. Normalize before comparing across events. High.

## 3. Subagents

Runs m5 (foreground), m8 (background), c2 (cap), m6/m7 (auto mode).

- SubagentStart `additionalContext` arrives in the subagent's **first** request, as a system-role message `SubagentStart hook additional context: ...`. High.
- PreToolUse, PostToolUse and PostToolBatch inside the agent carry `agent_id` and `agent_type: "probe:worker"`. Main-thread events have neither. High.
- SubagentStop `decision:"block"` works, foreground and background: the subagent gets the reason and continues; next event has `stop_hook_active: true`. `last_assistant_message` was the final text of each attempt (`REPORT-1 plain text`, then `REPORT-2 with VERDICT`); the parent received only the last. High.
- Cap: always-block gave 9 SubagentStop events (8 continuations), then the 9th report went to the parent **as a normal completed result**, with no sign that it had failed the gate. The hook must record the failure itself. High.
- Background agents: SubagentStop's `background_tasks` lists **the stopping agent itself** as running. Do not use "background_tasks is non-empty" to skip that gate. The main `Stop` fires while the agent runs, with it in `background_tasks`; its later report enters as a `UserPromptSubmit` whose prompt starts `<task-notification>`. High.
- **Compaction fires SubagentStop too**, with `agent_type: ""`. The `^probe:` matcher did not run for it. If a tool call is attempted during compaction, PreToolUse has an `agent_id` and no `agent_type`. So `agent_id` alone does not mean "one of our agents". High.
- **SubagentHandback: not observed.** It was absent from subagent tools in `default` mode. In `auto` mode the Agent call was refused before a subagent started: `Auto mode is unavailable: its safety check does not run for this session` (the check is server-side and the localhost URL cannot supply it). I did not try to get around that check. The conflict between hooks.md:2981 and changelog 2.1.353 **stays open**.

## 4. Stop

Runs m1, m3, m4.

- Block once: first event `stop_hook_active:false`, reason delivered to the model, next event `true`, turn ends. High.
- Always block, no tool calls: 9 Stop events = 8 continuations, then `A hook blocked the turn from ending 9 consecutive times-overriding and ending turn`. Exit 0, but **the final `result` was an empty string**. High.
- Always block, with a tool call between stops: 15 Stop events and no override; only `--max-turns 30` ended it. Confirms that the cap resets on tool use. Keep our own persisted counter. High.

## 5. SessionStart and compaction

Runs m1, s1, s2, s6, s7, a1-a3, h1-h13.

- Headless `source` values seen: `startup`, `resume` (`--resume`), `fork` (`--resume --fork-session`), `compact` (manual and auto). `clear` not tried.
- Context arrives in the first request as a system-role message (user-role text for haiku-4-5). After compaction it follows the summary. High.
- **Undocumented: repeated text is not re-added on resume.** One session: start with text A, resume with B, resume with A, resume with A. The hook ran and returned A, but the requests held only `A, B`, so **the stale B was the last state the model saw**. PostToolBatch context with identical text was added each time, so this is not general. Put something unique (timestamp or revision number) in the restore text. High for the observation; the unique-text remedy is inferred from changed text being added.
- PreCompact runs headlessly: manual with `claude -p "/compact focus on gates" --resume <id>` (`custom_instructions:"focus on gates"`), auto with `--autocompact 100000` and a scripted usage of 150,000 tokens (`custom_instructions:null`).
  - Plain stdout is included in the compaction request. **JSON with `hookSpecificOutput.additionalContext` is dropped.** Use plain text.
  - Observed order: PreCompact, SubagentStop (`agent_type:""`), SessionStart `compact`, PostCompact. SessionStart runs **before** PostCompact.
- Git Bash turns the argument `/compact` into `D:/Git/compact`. Set `MSYS_NO_PATHCONV=1` in test scripts.

## 6. PostToolBatch

Runs m1, m2. Fires once per batch, also when the only call was refused. For a batch of four (ok, hook-denied, ok, failed) all four entries are present, in call order. Keys are only `tool_name, tool_input, tool_use_id, tool_response`: **no status or error flag**. A denied call looks like a success whose `tool_response` is the denial text. Neither PostToolUse nor PostToolUseFailure fires for a hook-denied call. So a tracker on PostToolBatch alone must check the disk, or join on `tool_use_id` with PostToolUse. High.

## 7. Skill discovery

| Layout | validate | Loaded skills |
|-|-|-|
| `skills/<module>/<name>/SKILL.md`, no key | exit 0, **no warning**, no skills listed | **none** (debug: `Loaded 0 skills`) |
| `"skills": ["./modules/ux/skills/", "./modules/frontend/skills/", "./modules/core/skills/"]` | lists all three | `array3:ux-one`, `array3:frontend-one`, `array3:core-one` |
| nested, with `"skills": ["./skills/ux/","./skills/frontend/","./skills/core/"]` | lists all three | `nested-keyed:ux-one`, `:frontend-one`, `:core-one` (run c3) |
| key naming a missing directory | error, exit 1 | - |

First two confirmed in the refused real run's init message. High. CI should compare the `provides.skills` list from `validate --json` with the expected count, because an empty result passes.

## 8. TaskCompleted

| Setup | Task tools | Result |
|-|-|-|
| no `--model` (resolved to claude-opus-5-6 here) | no | `No such tool available: TaskCreate. TaskCreate is disabled for this session` |
| same + `--allowedTools TaskCreate TaskUpdate` | yes | TaskCreated and TaskCompleted fire |
| `--model claude-haiku-4-5` | yes | both fire |

A block works: the tool result is `TaskCompleted hook feedback:\nPROBE_TASKBLOCK review missing`, and a second TaskUpdate succeeds. So it can be triggered on the default model only by opting in. Agrees with tools-reference.md. Whether a model would use the tools unprompted is not tested. High.

## 9. Manifest keys

| Manifest | validate | At load (`--plugin-dir`) |
|-|-|-|
| `engines {"claude-code": ">=2.1.334"}` | ok, also `--strict` | - |
| `>=9.0.0` | ok, silent | **loads anyway**: `engine-range-exempt ... read from a local folder` |
| `"banana"` | error, exit 1 | loads, `engine-range-invalid` warning |
| `engines` as a string | warning, exit 0 | - |
| extra key `engines.node` | silent | - |
| `optionalDependencies: ["superpowers"]`, `["superpowers@claude-plugins-official"]`, `[{name, marketplace, version}]` | ok, also `--strict` for the object form | first and third loaded with the target absent, **no message** |
| as an object map | warning `must be a list of plugin names` | loads |
| entry is a number | warning `Must be "name", "name@marketplace", or an object with a name` | - |
| unknown sub-key, or `version: "banana"` | **silent** (same for `dependencies`) | bad version loads silently |
| same name in both lists | warning: `it is required. List it once.` | - |
| `dependencies` with the target absent | ok | **plugin not loaded**, `dependency-unsatisfied` in `plugin_errors` |

High for the messages. Not tested: that `optionalDependencies` installs anything, and `engines` enforcement for a marketplace install; both need a real install, which was out of bounds.
Also: unknown hook event = warning, exit 0. Invalid `onFailure` = error, exit 1.

## 10. Effect on 05-platform.md

- Confirmed: exec form, onFailure table, Stop cap and reset, SubagentStart, Task tools, `skills` array.
- Answered: experiments 2, 5, 6, 7, the validate part of 1.
- Correct or add: PostToolBatch cannot replace PostToolUse for tracking without a disk check; restore text must be unique per resume; `agent_id` alone does not identify our agents; SubagentStop `background_tasks` includes itself; the cap releases a failed report silently.
- 05 says to skip the Stop gate on background tasks. That works on `Stop`, and must not be copied to `SubagentStop`.

## 11. Still unknown

1. SubagentHandback: all of it (needs real auto mode).
2. Whether real models follow deny reasons, stop reasons and injected context.
3. `optionalDependencies` install and cross-marketplace behavior; `engines` on installed plugins.
4. `source: clear`; ids for forks, teammates and resumed agents; compaction inside a subagent.
5. `bashEditDiff` beyond one sample.

Leftover outside work-13: the one real run left its normal session transcript under `~/.claude/projects/` (folder name ending `work-13-p1`). Not removed.

## 12. Live checks of the finished plugin

Date 2026-12-28, Claude Code 2.1.358, Windows 11. All runs went through `tests/live/mock-api.cjs`: a scripted API on 127.0.0.1, a
dummy key, an empty configuration folder. Rows marked (test) are repeated by `npm run test:live`; the others were seen in single
runs. The limits of section 0 hold here too: nothing shows what a real model does.

### Typed commands

| How the text arrives | `UserPromptExpansion` | Fields |
|-|-|-|
| Plugin command typed as the prompt (test) | fires, after `UserPromptSubmit` | `expansion_type: "slash_command"`, `command_source: "plugin"`, `command_name: "ux-superpowers:approve"`, `command_args`: the rest as typed, quotes kept |
| Command of the project, `.claude/commands/` | fires | `slash_command`, `command_source: "projectSettings"` |
| Prompt of an MCP server (test) | fires | `mcp_prompt`, `command_source: "mcp"`, `command_name: "mcp__<server>__<prompt>"` |
| Command inside a message, or on its second line (first case: test) | does not fire | |
| Task of a subagent (test) | does not fire | |
| `ScheduleWakeup` with the command as its prompt (test) | does not fire. `UserPromptSubmit` fires with the full text, and the model gets it as plain text | |

- `CronCreate` in a headless session: the task never ran, in 3 runs that stayed open past its time. An interactive session was not tried.
- **Skill tool.** Unasked, it refuses a command with `disable-model-invocation`: "cannot be used with Skill tool due to
  disable-model-invocation". When the user's message mentions the command, the tool runs it ("Launching skill"), still without
  `UserPromptExpansion` (both: test).
- A headless session cannot be told from a person who types: same event, same fields.
- `additionalContext` reaches the model as a system-role message `UserPromptExpansion hook additional context: ...` (test).

### Tools

- **Denial**: the tool result is an error with the text `PreToolUse:<tool> hook error: ` and then the reason. Section 2 said that
  there is no prefix.
- **`Monitor` reaches `PreToolUse` hooks for `Bash`** (test). This is documented, in
  [Match Monitor commands](https://code.claude.com/docs/en/hooks.md#match-monitor-commands): since 2.1.314, `PreToolUse` and
  `PermissionRequest` hooks with a `Bash` matcher such as `Bash|PowerShell` also run for shell commands of `Monitor`.
  `PostToolUse` hooks with one do not, and neither does any for a WebSocket watch. The hook gets a `Bash` call and can deny it; its
  `allow` and `updatedInput` have no effect. A matcher that names `Monitor` gets the input of the `Monitor` call instead. Seen in
  2.1.358: `tool_name: "Bash"` with `command` and `description` for the matcher `Bash`, `tool_name: "Monitor"` for the matcher
  `Monitor`, and `PreToolUse:Monitor` as `hook_name` in the event stream for both. Our matcher needs no `Monitor`.
- **`tool_response` of `Write`** (new file: test): `type: "create"`, `filePath`, `content`, `structuredPatch: []`,
  `originalFile: null`, `userModified`. For an existing file `type: "update"`, `originalFile` with the old text and a filled
  `structuredPatch`.
- **`tool_response` of `Edit`** (test): no `type`. `filePath`, `oldString`, `newString`, `originalFile` (whole file),
  `structuredPatch`, `userModified`, `replaceAll`. A tab shows as two spaces in the patch.
- **Turned off** (test, both in `.claude/settings.json` of the project): with `disableAllHooks: true` no hook of any plugin ran, the
  commands stayed, and a typed approval only put the text of the command before the model. With the plugin's ID set to `false` under
  `enabledPlugins`, its commands and hooks were gone and those of another plugin still ran.
- A file reached through a linked folder keeps the typed path in `tool_input.file_path`.

### Subagents

- `agent_id` is the same in `SubagentStart`, in `PreToolUse` and `PostToolUse` inside the agent, and in the `agentId: ...` that the
  main model is told (test). It is absent in the main session. `ux evidence --by reviewer:<id>` therefore works with what Claude sees.
- **`SubagentStop`** (test, foreground and background): `last_assistant_message` held the text of the agent's last message, and
  that text was in the result that the main session got. Text beside an earlier tool call was not in the field (single run). Of two text
  blocks in the last message, only the second was in the field and in the result (single run). After a `decision: "block"` the agent goes on with
  `stop_hook_active: true`, and the message from before the question was not in the result. So a hook that asks for something missing has to ask
  for the complete result.
- `permission_mode` is in the input of `SubagentStop`. In `auto` no subagent started: "Auto mode could not evaluate this action
  and is blocking it for safety". So `SubagentHandback` is still not observed. The documentation says that the field then is not the
  report, the changelog of 2.1.353 says that it is.
- `skills` of a plugin agent takes a list on one line, with or without the prefix of the plugin. A name that does not exist is left
  out, and the agent starts without it.
- `tools` of a plugin agent may name a tool that is not there: with `Read, Bash, PowerShell, NoSuchTool` in a session without PowerShell,
  the agent started with `Read` and `Bash` (single run). The documentation refuses only an agent
  [without any usable tool](https://code.claude.com/docs/en/errors.md#agent-would-be-spawned-with-zero-tools). So `ux-qa` names both
  shells: on Windows without Git Bash, PowerShell is the only one. That system was not tried.
- The end of a background agent arrives as `UserPromptSubmit` with a `<task-notification>` text.

### Stop, compaction and resume

- The reason of a block arrives as a user message `Stop hook feedback:` (test). `systemMessage` shows up as an informational event
  for the person (test).
- `/compact`: `PreCompact` has `trigger: "manual"`, and its plain text is in the summary request under "Additional Instructions".
  `SessionStart` then has `source: "compact"`. An automatic compaction does the same with `trigger: "auto"`.
- With a time in the text, the state was there again after the compaction and after every resume (test). This settles the
  "inferred" of section 5.

### Test setup

- **Text from the folders above the project reaches a run, in spite of an empty configuration folder.** The folder for temporary
  files on Windows is below the home folder, so a test project there finds what is in `~/.claude`. Two searches do this:
  - Project skills, agents and commands: up to the top of the repository. `git init` in the test project stops it.
  - `CLAUDE.md`, `.claude/CLAUDE.md` and `.claude/rules/*.md`: past the top of the repository. All three kinds arrived in the request
    from above a project with `git init`. `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1` in the environment stops it (test).
- Claude Code leaves `<temp>/claude/<id>/<session>/` behind after a headless run. The harness gives each run a temp folder of its own
  and removes it (test). On macOS that takes `CLAUDE_CODE_TMPDIR`, because the default there is `/tmp`
  ([environment variables](https://code.claude.com/docs/en/env-vars.md)). Not tried on macOS.
- `claude plugin validate` was not run on the finished plugin: neither its `--help` nor the documentation says that it needs no login and no
  network. Instead the test checks that the `init` message has no plugin errors and lists the skill and both commands.
