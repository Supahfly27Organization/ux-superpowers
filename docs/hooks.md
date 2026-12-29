# Hooks

Hooks are small programs that Claude Code runs at fixed moments, such as before an edit. This plugin uses them to tell Claude
about the state of the project and to enforce a few rules.

**The hooks are a workflow guard, not a security boundary.** They help a person and an agent who both want to follow the
workflow. They do not stop a program that wants to get past them. What decides in the end is the CI check ([ci.md](ci.md))
together with a protected branch.

`ux` stands for `node "<plugin folder>/scripts/ux.cjs"`. The modes `off`, `warn` and `block` are the values of `enforcement`
in [configuration.md](configuration.md#enforcement). The default is `warn`.

A folder is a project when it has `docs/ux-superpowers/config.json`. Everywhere else the hooks do nothing, with two
exceptions: the hint on a prompt, and the answer to a typed approval.

## Overview

| Hook | Runs | Can it stop something? | Writes |
|---|---|---|---|
| `SessionStart` | When a session starts or is resumed, and after its context was compacted | No | Nothing |
| `UserPromptSubmit` | On every prompt, in every folder | No | Nothing |
| `UserPromptExpansion` | When someone types `/ux-superpowers:approve` or `/ux-superpowers:reject` | No | The decision and one line in the log. It also marks the code as used and removes the request |
| `PreToolUse` | Before Claude edits a file or runs a shell command | **Yes** | Notes about the session |
| `PostToolUse` | After Claude edited a file | No, the edit is done | The log of edits, notes about the session and the file |
| `SubagentStart` | When Claude starts a subagent | No | One line in the log |
| `SubagentStop` | When a reviewer of this plugin ends | The reviewer has to go on, once | Notes about the session |
| `PreCompact` | Before the context is compacted | No | Nothing |
| `Stop` | When Claude ends its turn | In `block`: Claude has to go on, a few times | Notes about the session |

The decision goes to `decisions/` in the folder of the feature, which you commit. Everything else goes to `.ux-superpowers/`,
which git ignores. The files there are small, and nothing removes old ones. The log of edits has one file for each edited file
in `events/files/`, so an edit reads only what was logged about its own file. You can delete the folder. Then open approval
requests are gone, and later reviews count as `unverified`, because nobody knows any more who wrote what. After the next
edit of an item, the log knows only its new author, and a review by an earlier one is not noticed. `unverified` also goes for a
review of work that a damaged line of the log can be about, and of work that a session from before an update of the plugin
edited in turns with a newer one.

When something in `.ux-superpowers/events` cannot be read, `ux status` and `ux evidence` name it. This can be missing
permission, or a file or a dead link in the place of a folder. Repair it, or move the folder away. Moving it away has the same
effect as deleting it. Until then no review by an agent is recorded that needs to know who wrote the work.

## What each hook does

### SessionStart

Gives Claude a short overview: features in progress, open critical findings, approval requests that wait for you, files that
cannot be read, and the next command. One line gives the order beside the other two frameworks: approved stories if there are any, then this
plugin up to the handoff, then `superpowers:brainstorming` if it is installed. It has at most 2,000 characters and is the same in every mode.

With the module `frontend`, one line of at most 500 characters names the framework of each client, with the installed versions of the
framework, React and Vite. The hook only reads `package.json` files, the nearest folders first. It ends after 0.3 seconds or 5,000
folders, and then the line says that a client may be missing. `ux stack` searches up to 30 seconds and 100,000 folders. There is no line
when the whole project was searched, holds no client and no `package.json` is damaged.

### UserPromptSubmit

When a prompt clearly asks for UI work, Claude gets one sentence that names the kind of work and the skill of this plugin. That skill
leads to the [playbook](architecture.md#playbooks) for it. The sentence also says that the skill describes when Product Superpowers and
`superpowers:brainstorming` come, if they are installed.

It recognizes only clearly worded requests, in English. On prompts it was not built on, it found 11 of 30 UI requests, and in
another set with indirect wording 8 of 100. It gave 1 false alarm in 170 other prompts. So no hint does not mean that a prompt
is not UI work. In a project with the mode `off` there is no hint.

Claude can also pick the skill by itself, and you can type `/ux-superpowers:using-ux-superpowers`.

### UserPromptExpansion

Records your decision when you type the command with a code. It is the only part of the plugin that records a decision as
made by a person. Every typed command gets an answer that Claude repeats to you: what was recorded, or that nothing was
recorded and why.

Type the command as a message of its own. Then this is what happens:

| How the command arrives | Result |
|---|---|
| You type it as a message of its own | Recorded |
| You type two of them in one message | Nothing is recorded. Claude tells you |
| It stands in the middle or at the end of a message | Nothing is recorded. Claude can then open the command itself, and its text says that nothing was recorded |
| Claude calls it on its own | Claude Code refuses |
| It is the task of a subagent | The subagent gets it as text. Nothing is recorded |
| It is a scheduled prompt | Claude gets it as text. Nothing is recorded |
| It comes from an MCP server | Nothing is recorded |
| Claude starts another session with it, `claude -p "/ux-superpowers:approve …"` | The hook refuses the shell command |
| Claude runs the hook itself in a shell, `node …/hook.cjs user-prompt-expansion` | The hook refuses the shell command |
| Another program starts such a session, or runs the hook | **Recorded, as if you had typed it.** See [below](#what-gets-past-the-hooks) |

Each row was tried in Claude Code 2.1.358, except a program that runs the hook: only the tests of the hooks show that. For
scheduled prompts that was a wakeup in a session without a terminal, the way `/loop` repeats a prompt at an interval that
Claude chooses. A task with a fixed time did not run in such a session, so what
happens with one is not known from a test. The documentation of Claude Code says that a scheduled prompt reaches Claude as
plain text when only a person may start the command, as is the case here.

### PreToolUse

For the file tools `Write`, `Edit` and `NotebookEdit`:

| Edit of | `off` | `warn` | `block` |
|---|---|---|---|
| A record in `decisions/`, `evidence/` or `findings/` | Refused | Refused | Refused |
| A file in `.ux-superpowers/` | Refused | Refused | Refused |
| A UI file whose design is not approved | – | A note | Refused |
| A UI file that belongs to no feature | – | A note | A note. Refused when `ui.unknown` is `block` too |
| An approved requirement, screen or other item | – | A note on what it reopens | The same note |
| `config.json`, when it changes what is checked or who approves | A note | A note | A note |

UI files are those that `ui.include` in `config.json` names. The list starts empty, and then no UI file is checked.

For shell commands, in `Bash`, `PowerShell` and `Monitor` (`hooks.json` does not name `Monitor`, because Claude Code gives its
commands to the hooks for `Bash`):

- `gh pr create`, `gh pr merge`, `gh release create` and `npm publish`, while a feature whose UI files Claude edited here is
  not verified: a note in `warn`, refused in `block`. When a part of the log of edits cannot be read, or one
  of its files has no readable line, this goes for every feature that is not verified. It also goes for a feature
  with a file that cannot be read or is damaged, because nobody knows which UI files it claims. A log that does not exist
  counts as "no edits".
- A command that starts `claude` with a typed approval or rejection: refused in every mode.
- A command that runs `hook.cjs` with `user-prompt-expansion`, the hook that records a typed approval: refused in every mode.
  To test that hook, run it in a terminal of your own.

When the folder of the features, or a file or folder in it, gives no permission to read, nobody knows which UI files it claims.
Then an edit of a UI file that no other feature is known to claim is a note in `warn` and refused in `block`. A file with
damaged content gives a note only, so that Claude can go on and repair it.

A note goes to Claude, not to you. A note about a UI file comes once per file and session, or each time when
`.ux-superpowers/sessions` cannot be written. When an edit or command is refused,
Claude gets the reason. Its `Next:` line names the open approval request when there is one for the checkpoint that is missing.

### PostToolUse

Writes down which agent changed which file and which items in it. `ux evidence` uses this to tell whether a reviewer also
wrote the work. When an edit makes a check result out of date, Claude gets a note, also in `off`. When no component of the
feature lists the file, the note gives the `ux evidence` command that names it, because `ux status` can miss that. The note comes once
per session for each result, and once per project for the same content of the file.

When a component (`PCMP`) lists the file, Claude also gets the errors of a quick check in it, at most three with their lines, and how
many more there are:

- They are the same raw colors, secrets and unreadable files that `ux lint` reports as errors for this file.
- **Foreign text sizes and typefaces are left out,** although `ux lint` calls them errors. To know them, it has to read the styles of the
  whole project, which can take seconds. The note says so. Without another error there is no note about them.
- It comes once for each content of the file, whoever edits it, in all sessions together. A new content with the same error gets a new note.
- Doubtful results, the notes of `ux lint`, are left out. A component that only a bug fix lists has no errors about colors. When a
  finished feature lists it too, they come, and the note says that only the own change is meant. It never asks for a design.
- With the mode `off` there are no errors.
- A rule whose quick check fails writes one line to stderr. The rest of the note comes all the same.
- When many features list the same file, the hook starts on no further one after 2 seconds. `ux lint <feature>` always checks everything.

### SubagentStart

Writes down that the agent exists. So `ux evidence` can tell a real reviewer from an invented name.

### SubagentStop

Looks at the last message of the reviewers `ux-reviewer`, `ux-qa` and `frontend-reviewer`. Its last line has to be `Verdict: pass`,
`fail`, `blocked` or `not-verified`. If it is not, the reviewer is asked to send the complete result again with a verdict, because
Claude gets only its last message. That happens once for each reviewer, in `warn` and in `block`. If the verdict is still
missing, the result goes to Claude as it is.

The hook does not judge the verdict and does not record it: Claude does that with `ux finding` and `ux evidence`.

It stays silent **in auto mode**. There a subagent delivers its report through a tool, `SubagentHandback`. The documentation of
Claude Code contradicts itself about whether this hook then gets the report, and our tests cannot start a subagent in that mode.

### PreCompact

Asks that the names of open features, critical findings and approval requests stay in the summary.

### Stop

Looks at the last message of Claude. When it says that the work is done, although a feature whose UI files were edited in this
session is not verified:

- `warn`: you see a message, once for each state of the feature.
- `block`: Claude is told what is missing and goes on. That happens at most twice for the same state of a feature, and three
  times per feature and session. `retries.stopBlocks` changes this.

It stays silent while an approval request waits for you. Claude can always end its turn by saying what is open.

When the features folder cannot be read and Claude says that the work is done, you see one message for each session, also in `block`.

## What gets past the hooks

- **Edits that do not use the file tools**: shell commands such as `sed` or `echo … > file`, scripts, tools of MCP servers,
  your own editor. The CI check finds changed UI files whatever changed them.
- **Records written through the shell.** A command can write a file into `decisions/` that looks like an approval of a person.
  The CI check finds a changed or deleted record, but it cannot tell a new false one from a true one.
- **Commands that the text does not show**: a release, a start of `claude` or a call of the approval hook in a script, an alias or a variable, or in a
  command of more than 100,000 characters.
- **A change of the config.** Claude can edit `docs/ux-superpowers/config.json` with its file tools, for example to turn `block`
  into `warn` or to empty `ui.include`. It gets a note that asks it to tell you, and the edit goes through. **When the file is
  invalid, the defaults apply, so no file counts as UI and no edit of UI files is checked.** The overview at the start of a session
  names the error. The CI check warns about a changed config and fails on an invalid one.
- **An approval typed by a program.** The hook sees the text of a prompt, not who typed it. When a program starts Claude Code
  with the approval command, or runs `hook.cjs` itself, the approval is recorded as yours. That includes a script that Claude wrote. Look at new files in
  `decisions/` when you review a pull request. Where you need proof, let the CI check ask for an approving review
  ([ci.md](ci.md)).
- **Changes in `.ux-superpowers/` through the shell.** They can fake a request, the log of edits or the number of stops.
- **Claims that the work is done in unusual words**, or in another language than English.
- **A session that was started above the project folder.** Edits are still checked. The overview at the start, the log of
  subagents, `SubagentStop`, `Stop` and the check of release commands do not find the project. A typed approval gets the answer that nothing
  was recorded.
- **Folders that cannot be read above the features.** Without permission for `docs/ux-superpowers`, the hooks do not find the
  project and say nothing. When only the folder of the features cannot be read, `Stop` tells you once.
- **A hook that fails.** When `node` is missing, or the hook has an error or runs longer than 10 seconds, the action goes on.
  The reason is in the debug log of Claude Code (`claude --debug`). With a Node.js older than 22 it is the same, but Claude
  hears of it at the start of a session in a project, and as the answer to a typed approval.

## What it costs in time

Claude waits for each hook. Measured on one Windows computer:

| Hook | In Claude Code, one feature | Largest project tried, hook alone |
|---|---|---|
| `SessionStart` | 165 ms | 256 ms |
| `UserPromptSubmit` | 90 ms | – |
| `UserPromptExpansion`, code unknown | 103 ms | – |
| `PreToolUse`, UI file | 122 ms | 626 ms |
| `PreToolUse`, ordinary shell command | 92 ms | 71 ms |
| `PreToolUse`, `gh pr create` | – | 452 ms |
| `PostToolUse`, UI file | 125 ms | 763 ms |
| `Stop`, when the work is said to be done | 123 ms | 715 ms |

These are medians, of 5 to 10 calls in the first column and 9 in the second. Single calls took up to 0.3 seconds in the first
and up to 1.7 seconds in the second. The largest project had 50 features. For the rows about UI files and `Stop`, all of them
listed the same file, which is a worst case.

The number of logged edits hardly matters. With 50,000 of them, `PostToolUse` took 0.1 to 0.2 seconds. The first edit of a
file after an update from a version that kept one log for each day can take 0.1 to 0.2 seconds longer.

About 40 ms of each call is the start of Node.js. Where there is no project, a hook takes about 50 to 65 ms.

The line about the clients and the errors in a component came later. Measured against the version before them, both in turns: a
session start took as long as before in a small project and 0.3 seconds longer in one with 12,000 folders. An edit of a component
of 300 lines took 0.06 to 0.1 seconds longer, also in a feature with 200 components, and 1.1 seconds longer when 50 features list the
file. In a real project with 52,000 files it took 0.25 seconds, 0.09 of them for the errors.

## How to turn them off

| What | How | Tried? |
|---|---|---|
| The rules in one project | `"enforcement": "off"` in `docs/ux-superpowers/config.json`. Records and `.ux-superpowers/` stay protected, typed approvals still work, and the overview, the log and the note about outdated results stay. The hint stops | Yes, in the tests of the hooks. Typed approvals once by hand |
| The plugin in one project, for you only | `{ "enabledPlugins": { "ux-superpowers@ux-superpowers": false } }` in `.claude/settings.local.json` of the project | Only in `.claude/settings.json`, for a plugin loaded with `--plugin-dir` (`ux-superpowers@inline`). The rest is from the documentation |
| The plugin everywhere | `claude plugin disable ux-superpowers@ux-superpowers` | No, from the documentation. Removing the plugin as the [README](../README.md#uninstall) says was tried |
| All hooks | `"disableAllHooks": true` in a Claude Code settings file | Only in `.claude/settings.json` of a project. Other files: from the documentation |

`disableAllHooks` stops **your own hooks and those of all other plugins too**. According to the
[documentation](https://code.claude.com/docs/en/hooks.md#disable-or-remove-hooks), a `false` in the settings of a project overrides
a `true` in your user settings, and hooks from the managed settings of an organization keep running.

A single hook cannot be turned off. **Without the hooks, typed approvals record nothing.** The `ux` commands and the CI check
still work.

## For developers of the plugin

`hooks/hooks.json` registers the hooks, and all of them run `scripts/hook.cjs`. `npm run test:live` tries them in the
installed Claude Code ([tests/live](../tests/live/live.test.cjs)). What Claude Code sends to hooks, field by field, is in
[the notes on the live checks](research/13-live-hooks.md#12-live-checks-of-the-finished-plugin).
