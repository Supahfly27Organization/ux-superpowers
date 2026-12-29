# UX Superpowers

A Claude Code plugin that records which design a person approved, and which checks passed, for user interface work.

Requirements, screens, components and approvals are files in your project. Each approval is bound to the exact content that
was approved. When something changes, only what depends on it has to be approved again.

This is an early version, 0.1.0.

## What it does

- **Status.** Each feature has checkpoints: structure, design, handoff to code, and verified. In a new product, the brief is
  signed before them. A command line shows which have passed, what is missing and what to do next.
- **Approvals.** You approve by typing a command with a code. Claude cannot run that command to approve for you.
- **Hooks.** They tell Claude the state of the project, and warn about edits of UI files whose design is not approved. Set
  to `block`, they refuse such edits.
- **A CI check.** It reads the changes of a pull request and reports UI files that no approved design or current check covers.
- **Skills.** One teaches Claude this workflow. The other 23 cover the way from the idea to tested code: research, structure, look,
  texts, prototype, reviews, handoff, code and tests. Three of the ten agents only review, and they cannot edit.
- **Playbooks.** They give the order of the skills, and where you sign, for a [new product](playbooks/greenfield.md), a
  [feature](playbooks/new-feature.md), a [redesign](playbooks/redesign.md) and an [audit](playbooks/audit.md).

## What it does not do yet

- Its commands do not run your tests or reviews. They record the results that Claude or you report.
- It has no user interface of its own.
- It is a workflow guard, not a security boundary. An approval is a record, not proof of who gave it. See
  [what gets past the hooks](docs/hooks.md#what-gets-past-the-hooks).

## Requirements

- Claude Code 2.1.334 or later. It was tested with 2.1.358 on Windows only.
- Node.js 22 or later, with `node` on the `PATH`. The hooks run with it. If it is missing, they do nothing. If it is
  older, they do nothing either, but Claude is told at the start of a session.
- Git, for the installation below and for the CI check.

The plugin has no other dependencies and sends nothing over the network.

## Install

You need read access to the repository. In a terminal, in the folder where you keep such things:

```bash
git clone https://github.com/Supahfly27Organization/ux-superpowers.git
claude plugin marketplace add ./ux-superpowers
claude plugin install ux-superpowers@ux-superpowers
```

Claude Code then loads the plugin from this folder, so keep it. Start a new Claude Code session to use the plugin.

The two `claude` commands, and those under [Uninstall](#uninstall), were tried on Windows with Claude Code 2.1.358 and a clone on
the same computer. Cloning from GitHub and the update by `git pull` were not tried.

To try the plugin without installing it, start Claude Code with the folder:

```bash
claude --plugin-dir ./ux-superpowers
```

In this documentation `ux` stands for:

```text
node "<plugin folder>/scripts/ux.cjs"
```

`<plugin folder>` is the folder you cloned. You can define `ux` for the terminal you have open. In Bash or Zsh:

```bash
ux() { node "<plugin folder>/scripts/ux.cjs" "$@"; }
```

In PowerShell:

```powershell
function ux { node "<plugin folder>/scripts/ux.cjs" @args }
```

## Try it in five minutes

The repository has an example project, a small shop whose feature `checkout` has passed every checkpoint. Its approvals are
samples. Work in a copy. In the folder that holds `ux-superpowers`:

```bash
cp -r ux-superpowers/examples/checkout shop
cd shop
git init
```

**1. See the status.**

```bash
ux status checkout
```

All four checkpoints say `passed`.

**2. Change a requirement.** In `docs/ux-superpowers/features/checkout/requirements.json`, change `after a payment` to
`after every payment`. Then look again:

```bash
ux status checkout
```

`structure` is now `stale`, and the checkpoints after it are `blocked`. The output names the changed requirement and what
depends on it.

**3. Ask for approval.**

```bash
ux request checkout structure
```

This prints what the approval covers, the results of the reviews, the open findings and a line such as
`/ux-superpowers:approve k7q2mz`. The code is different each time. It works once, for 72 hours, while the content, the missing
points and the critical findings stay the same.

**4. Approve.** Start Claude Code in the folder `shop`. If you did not install the plugin, add
`--plugin-dir ../ux-superpowers`.

```bash
claude
```

Type the line from step 3 as a message of its own. A hook records the approval in
`docs/ux-superpowers/features/checkout/decisions/`, and Claude tells you the result. In normal work you do not need the
terminal for step 3: Claude runs `ux request` and shows you the line.

**5. See a refused edit.** In `docs/ux-superpowers/config.json`, change `"warn"` to `"block"`. Then ask Claude:

```text
In src/checkout/receipt.js, change "Paid" to "Paid in full".
```

The hook refuses the edit. `structure` has passed again, but `handoff` is now `stale`: an acceptance criterion depends on the
requirement you changed and has to be checked again before anyone changes the code. With `"warn"`, the edit goes through and
Claude gets a note.

## Use it in your own project

In the root folder of the project:

```bash
ux init
```

This creates `docs/ux-superpowers/config.json`. List your UI files there under `ui.include`, for example `"src/**/*.tsx"`.
**While that list is empty, no edit is checked.** Then start Claude Code and say what you want to build or change. If Claude
does not pick up the workflow by itself, type `/ux-superpowers:using-ux-superpowers`.

Commit `docs/ux-superpowers/`. The folder `.ux-superpowers/` is local, and git ignores it.

The default mode is `warn`: hooks and CI report problems and refuse almost nothing. [Configuration](docs/configuration.md)
describes `block` and `off`.

## Update

```bash
git -C ux-superpowers pull
```

Then start a new session.

## Uninstall

```bash
claude plugin uninstall ux-superpowers@ux-superpowers
claude plugin marketplace remove ux-superpowers
```

Then you can delete the folder you cloned. This stays in each project that used the plugin:

| What | Remove it when |
|---|---|
| `docs/ux-superpowers/`: requirements, screens, approvals and check results | You no longer want this record. It is part of your repository |
| `.ux-superpowers/`: open requests, the log of edits, notes about sessions | At any time. It is local |
| The CI workflow, if you added one | Together with `docs/ux-superpowers/`. Without the project files the check fails |

Without `docs/ux-superpowers/config.json` a folder is no longer a project. The plugin, if still installed, then does only two
things there: it gives Claude the hint on prompts that ask for UI work, and it answers a typed approval by saying that nothing
was recorded.

## Read on

- [Hooks](docs/hooks.md): what each one does, what it cannot stop, how to turn it off
- [Configuration](docs/configuration.md): every setting
- [CI check](docs/ci.md): setup and rules
- [Checks in a browser](docs/browser-checks.md): verdicts computed from a Playwright report
- [Verdicts from Vitest and Jest](docs/unit-test-reports.md): the same for unit and component tests
- [File formats](skills/orchestration/using-ux-superpowers/references/file-formats.md): how to write requirements, screens and components
- [The example project](examples/checkout/README.md): more to try
- [The example app](examples/room-booking/README.md): one screen from the brief to checked React code. Agents did the work and the reviews; the approvals are samples
- [Architecture](docs/architecture.md): why it works this way

To work on the plugin itself: `npm test` runs the tests. `npm run test:live` runs the plugin in the installed Claude Code
against a scripted model on your computer. It needs no login, costs nothing and takes about two minutes.

## License

[MIT](LICENSE). See also the [third-party notices](THIRD_PARTY_NOTICES.md).
