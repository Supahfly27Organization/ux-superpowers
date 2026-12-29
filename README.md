# UX Superpowers

A Claude Code plugin for work on user interfaces. It leads Claude from an idea to tested code, stops where you have to decide,
and keeps in your project what you signed.

**For whom:** people who build an app, a website or a tool with Claude Code and want to decide themselves what it does and how it
looks. You need no knowledge of design. Your project needs no design tool.

Requirements, screens, texts, designs and approvals are files in your project. Each approval is bound to the exact content that
was approved. When something changes, only what depends on it has to be approved again.

This is an early version, 0.2.0. If you used 0.1.0 before, read [Update](#update) first.

## What you get

| Step | What Claude makes | What you do |
|---|---|---|
| Goal | A short brief: for whom, what for, what not | Answer questions. In a new product, sign `brief` |
| Structure | The screens, the ways through them, what each shows while it loads, when it is empty or when something fails, and grey drafts | Sign `structure` |
| Look | In a new product: three directions for the look. Then colors, type and shared components | Choose, then sign `foundation` |
| Design | All texts, and a prototype that you can click through. Other agents review it | Sign `design` |
| Handoff | A list of what the code has to do, with criteria to test | Nothing. An agent signs it, unless you change that |
| Code | The code and its tests. Other agents review it and compare the running app with the design | Decide what is left open |

Behind this are 24 skills, 10 agents, a command line called `ux`, hooks and a check for pull requests. Three of the agents only review. They
have no tool to edit files, but one of them can run commands.

Four **playbooks** give the order of the steps. Claude picks one by what you ask for:

| You want | Playbook | You sign |
|---|---|---|
| A new product | [New product](playbooks/greenfield.md). Cut into parts, the look is chosen once | Four times for the first part, twice for each later one |
| A new screen or ability in an app | [Feature](playbooks/new-feature.md). A small one is done in a few blocks of work | Twice |
| Better screens in place of old ones | [Redesign](playbooks/redesign.md). It starts with an audit | Twice, and once more if an old feature keeps some of its screens |
| To know how good your UI is | [Audit](playbooks/audit.md). It gives a list of findings and changes nothing | Not at all |

You sign more often when the shared look or a shared component changes: once for the change, and once for each feature that uses it. A bug fix, a
clean-up of UI code and an urgent fix have no playbook. They need tests and sometimes a check against the design, and no signature.

## What is asked of you

**You sign by typing a command with a code,** such as `/ux-superpowers:approve k7q2mz`. Claude shows you what it covers, what is still
open and the line to type. "Looks good" in the chat is not a signature. To refuse, type `/ux-superpowers:reject k7q2mz` and your reason.

The programs of the plugin see to this:

- Claude cannot run the command to approve for you, and its file tools are refused in the folders with approvals and results.
- Only a person can waive a checkpoint: with a code of its own, a reason and an end date.
- The command refuses to leave a critical finding as it is. Claude records it as fixed, or you waive the checkpoint.
- The commands and hooks of the plugin install nothing and send nothing over the network.

These are instructions to Claude, and no program stops it if it does not follow them:

- It installs nothing in your project before you said yes. A missing tool gives "not run, blocked" and the command to install it.
- It creates nothing in your Claude account before you said yes. This is about [Claude Design](#what-it-works-with).
- It leaves a major finding as it is only when a person decided so, and records who and why.
- It does not call simulated tests real, and invents no participants, quotes or figures.

**This is a workflow guard, not a security boundary.** An approval is a record, not proof of who gave it, and edits through a shell get
past the hooks. See [what gets past the hooks](docs/hooks.md#what-gets-past-the-hooks). By default the hooks only give Claude a note. In the mode
`block` they refuse edits of UI code whose design is not approved.

In the [configuration](docs/configuration.md#approvalsbrief) you can also let agents sign `brief`, `structure` and `design`.

## The page with the whole system

`docs/ux-superpowers/project/system.html` shows the colors, type sizes and distances of your product, and its shared components in their variants
and states. It is one file, needs no server and opens with a double click. You sign it with `foundation`.

It is there so that later screens look like the first ones. Claude is told to build new screens from this page, and the reviews compare them with
it. `ux render project` writes the values onto it, and `ux lint project` names what is missing on it.

## What it works with

None of these is needed.

| With | How |
|---|---|
| [Superpowers](https://github.com/obra/superpowers) | After the handoff it plans and builds. The last checks of this plugin come after it |
| [Product Superpowers](https://github.com/guhcostan/product-superpowers) | It goes first. Its approved stories are taken over and not asked for again |
| Claude Design | It can draw the prototype, as a private artifact in your account. It needs a paid plan. You can also use another tool, a designer or pictures, or let Claude draw HTML pages in the project. See [Claude Design](docs/claude-design-integration.md) |
| Playwright, Vitest and Jest | The result of a check is computed from the report of your own tests. See [browser](docs/browser-checks.md) and [unit tests](docs/unit-test-reports.md) |
| GitHub Actions | A [check](docs/ci.md) for each pull request finds changed UI files that no approved design or current check covers |

## What is not covered or not proven

- **Whether the plugin makes the work of Claude better is not measured yet.** <!-- evaluation -->
- **No test with real users has taken place.** The usability tests in our trials were simulated, and nobody used a screen reader.
- **The look may miss the character that you asked for.** In our trials, strangers told the designs from an ordinary page, but mostly did not see
  the traits that were wanted. Look at the pictures yourself before you choose.
- **Layouts for wide windows** were weak in our first example. It is not proven that they are good now.
- **Frameworks:** only React with Vite has a [profile](profiles/react-vite/README.md) of its own rules. In other projects Claude goes by your code. The checks
  in a browser are for the web. There are none for native apps.
- **Servers, payments and legal texts** are not made here. The playbooks say when to settle who does it.
- **Accessibility:** the review gives a result for each criterion of WCAG 2.2 A and AA. It names what a person still has to try, and never says that
  the app conforms.
- **Beside Superpowers 7.0.2 and Product Superpowers 1.0.0** Claude planned three projects as a trial. Nobody has tried a whole build.
- **Claude Design** was tried with one design on one day.
- **Systems:** the plugin ran inside Claude Code on Windows only. Its own tests also run on Linux and macOS.

## Requirements

- Claude Code 2.1.334 or later. It was tested with 2.1.358.
- Node.js 22 or later, with `node` on the `PATH`. The hooks run with it. If it is missing, they do nothing. If it is
  older, they do nothing either, but Claude is told at the start of a session.
- Git, for the installation below and for the CI check.
- For the reviews: a browser that Claude can take pictures with, such as Playwright in your project. Claude tells you when it is missing.

## Install

You need read access to the repository. In a terminal, in the folder where you keep such things:

```bash
git clone https://github.com/Supahfly27Organization/ux-superpowers.git
claude plugin marketplace add ./ux-superpowers
claude plugin install ux-superpowers@ux-superpowers
```

Claude Code then loads the plugin from this folder, so keep it. Start a new Claude Code session to use the plugin.

**On Windows, choose a short path.** The whole path of the folder `ux-superpowers` can have at most 99 characters. With a longer one git stops
with "Filename too long", when you clone and also when you update.

These commands, and those under [Update](#update) and [Uninstall](#uninstall), were tried on Windows with Claude Code 2.1.358 and a
clone of a repository on the same computer. Cloning from GitHub was not tried.

To try the plugin without installing it, start Claude Code with the folder:

```bash
claude --plugin-dir ./ux-superpowers
```

## First steps in your project

Start Claude Code in the root folder of your project and say what you want, for example:

```text
Add a page where members see their invoices and download them.
```

Claude should offer to set the project up. Say yes. If it does not pick up the workflow by itself, type
`/ux-superpowers:using-ux-superpowers`, and then what you want.

**Then name your UI files.** In `docs/ux-superpowers/config.json`, list them under `ui.include`, for example `"src/**/*.tsx"`.
**While that list is empty, no edit is checked.** The hooks and the CI check start in the mode `warn`: they report problems and refuse almost
nothing. [Configuration](docs/configuration.md) describes `block` and `off`.

Commit `docs/ux-superpowers/`. The folder `.ux-superpowers/` is local, and git ignores it.

### The command line

You rarely need it: Claude runs it for you. In this documentation `ux` stands for:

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

| Command | What it does |
|---|---|
| `ux init` | Sets a project up. Run it in the root folder |
| `ux status` and `ux status <feature>` | Shows which checkpoints have passed, what is missing and what to do next |
| `ux lint <feature>` | Looks for mistakes in the files, such as a screen that does not say what it shows when loading fails |
| `ux stack` | Shows the UI framework of your project and its tools |
| `ux help` | Lists all commands |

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

## Update

```bash
git -C ux-superpowers pull
```

Then start a new session. The [release notes](docs/release-notes.md) say what is new. If you use the CI check, change the commit in its
workflow too.

**Work finished with 0.1.0 can open again.** Your approvals stay valid records, but 0.2.0 asks for more:

- **Every screen needs its ten states,** such as loading, empty and error. A feature or redesign without them goes back to the checkpoint `structure`.
  Ask Claude to add the states. Then you approve `structure` and `design` again, an agent signs the handoff again, and the reviews of the
  design and of the app run again.
- **A new product (`greenfield`) opens again in any case,** because its brief now has a checkpoint of its own. When its screens have the ten states,
  approve `brief` and then `structure`. Nothing has to be reviewed again for that.

You can leave such work as it is until you change its code. With `block`, Claude cannot change that code before the handoff has passed again. With `warn`, the
default, it only gets a hint. Features and redesigns whose screens have the ten states stay passed.
More about it is in the [release notes](docs/release-notes.md#when-you-update-from-010).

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

- [Release notes](docs/release-notes.md): what changed since 0.1.0
- [Hooks](docs/hooks.md): what each one does, what it cannot stop, how to turn it off
- [Configuration](docs/configuration.md): every setting
- [CI check](docs/ci.md): setup and rules
- [File formats](skills/orchestration/using-ux-superpowers/references/file-formats.md): how to write requirements, screens and components
- [The example project](examples/checkout/README.md): more to try
- [The example app](examples/room-booking/README.md): one screen from the brief to checked React code. Agents did the work and the reviews; the approvals are samples
- [Architecture](docs/architecture.md): why it works this way
- [Evaluation](evals/README.md): how it is measured what the plugin changes, and [what came out so far](evals/results/README.md)

To work on the plugin itself: `npm test` runs the tests. `npm run test:live` runs the plugin in the installed Claude Code
against a scripted model on your computer. It needs no login, costs nothing and takes about two minutes.

## License

[MIT](LICENSE). See also the [third-party notices](THIRD_PARTY_NOTICES.md).
