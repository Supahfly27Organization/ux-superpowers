# UX Superpowers

A Claude Code plugin for work on user interfaces. It leads Claude from an idea to tested code, stops where you have to decide,
and keeps in your project what you signed. It is for people who build an app, a website or a tool with Claude Code and want to decide themselves
what it does and how it looks. You need no knowledge of design and no design tool.

This is an early version, 0.2.0. If you used 0.1.0 before, read [Update](#update) first.

## Install

You need:

- Claude Code 2.1.334 or later. The plugin was tested with 2.1.358.
- Node.js 22 or later, with `node` on the `PATH`. Check with `node --version`. Without it the hooks do nothing. With an older one they do nothing
  either, but in a project that is set up, Claude is told at the start of a session.
- Git, and read access to the repository.

In a terminal, in the folder where you keep such things:

```bash
git clone https://github.com/Supahfly27Organization/ux-superpowers.git
claude plugin marketplace add ./ux-superpowers
claude plugin install ux-superpowers@ux-superpowers
```

Claude Code then loads the plugin from this folder, so keep it. Start a new Claude Code session to use the plugin.

These commands, and those under [Update](#update) and [Uninstall](#uninstall), were tried on Windows with Claude Code 2.1.358 and a
clone from GitHub.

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

**Then ask Claude to list your UI files** under `ui.include` in `docs/ux-superpowers/config.json`, or do it yourself, for example
`"src/**/*.tsx"`. **While that list is empty, no edit is checked.** The hooks and the CI check start in the mode `warn`: they report problems and
refuse almost nothing. [Configuration](docs/configuration.md) describes `block` and `off`.

Commit `docs/ux-superpowers/`. The folder `.ux-superpowers/` is local, and git ignores it.

**To see it work before you use it,** take the small example shop. [Its page](examples/checkout/README.md#try-it) leads you through a changed
requirement, an approval and a refused edit in about five minutes.

## What you get

| Step | What Claude makes | What you do |
|---|---|---|
| Goal | A short brief: for whom, what for, what not | Answer questions. In a new product, sign `brief` |
| Structure | The screens, the ways through them, what each shows while it loads, when it is empty or when something fails, and grey drafts | Sign `structure` |
| Look | In a new product, before the grey drafts: three directions for the look, each with its own arrangement. One of them is drawn freely, and you hear which after you chose. Then colors, type and shared components | Name products you like, choose, then sign `foundation` |
| Design | All texts, and a prototype that you can click through. Other agents review it | Sign `design` |
| Handoff | A list of what the code has to do, with criteria to test | Nothing. An agent signs it, unless you change that |
| Code | The code and its tests. Other agents review it and compare the running app with the design | Decide what is left open |

Behind this are 24 skills, 10 agents, a command line called `ux`, hooks and a check for pull requests. Three of the agents only review. They
have no tool to edit files, but one of them can run commands.

Four **playbooks** give the order of the steps. Claude picks one by what you ask for:

| You want | Playbook | You sign |
|---|---|---|
| A new product | [New product](playbooks/greenfield.md). Cut into parts, the look is chosen once | At least four times for the first part, twice for each later one |
| A new screen or ability in an app | [Feature](playbooks/new-feature.md). A small one is done in a few blocks of work | At least twice, and once more the first time |
| Better screens in place of old ones | [Redesign](playbooks/redesign.md). It starts with an audit | The same, and once more if an old feature keeps some of its screens |
| To know how good your UI is | [Audit](playbooks/audit.md). It gives a list of findings and changes nothing | Not at all |

**The first time in a project** you also sign how its code is made (`foundation`). **You sign again when something you signed changes,** also after a
review found a fault. When the shared look or a shared component changes, you sign that change, and once more for each feature that uses it.

A bug fix, a clean-up of UI code and an urgent fix have no playbook and need no signature. The first two need tests, and a check against the design when they
touch an approved component. An urgent fix needs all checks. You can let it through first, with a code, and the checks are still owed.

## What is asked of you

**You sign by typing a command with a code,** such as `/ux-superpowers:approve k7q2mz`. Claude shows you what it covers, what is still
open and the line to type. "Looks good" in the chat is not a signature. To refuse, type `/ux-superpowers:reject k7q2mz` and your reason. A code
works once, for 72 hours, while the content, the missing points and the critical findings stay the same.

**Between the signatures Claude asks you things:** what the goal is, which look you like, who draws the prototype, whether it may install a browser.
Expect more questions than signatures.

**Expect it to take longer and to use more of your Claude plan than work without the plugin,** because several agents work on one feature. How much
more is not measured. Our one complete walk, a small screen of a new product with an agent in the role of the person, took over two hours from the
first signature to checked code, ten agents and six signatures.

The programs of the plugin see to this:

- Claude cannot run the command to approve for you, and its file tools are refused in the folders with approvals and results.
- Only a person can waive a checkpoint: with a code of its own, a reason and an end date.
- The command refuses to leave a critical finding as it is. Claude records it as fixed, or you waive the checkpoint. No program checks that it is
  really fixed: look at it yourself.
- The commands and hooks of the plugin install nothing and send nothing over the network.

These are instructions to Claude, and no program stops it if it does not follow them:

- It installs nothing in your project before you said yes. A missing tool, such as a browser for the reviews, gives "not run, blocked" and the
  command to install it.
- It creates nothing in your Claude account before you said yes. This is about [Claude Design](#what-it-works-with).
- It leaves a major finding as it is only when a person decided so, and records who and why.
- It does not call simulated tests real, and invents no participants, quotes or figures.

**This is a workflow guard, not a security boundary.** An approval is a record, not proof of who gave it, and edits through a shell get
past the hooks. See [what gets past the hooks](docs/hooks.md#what-gets-past-the-hooks). About UI code whose design is not approved, the hooks by default
only give Claude a note. In the mode `block` they refuse the edit.

In the [configuration](docs/configuration.md#approvalsbrief) you can also let agents sign `brief`, `structure` and `design`.

## The page with the whole system

`docs/ux-superpowers/project/system.html` shows the colors, type sizes and distances of your product, and its shared components in their variants
and states. It is one file, needs no server and opens with a double click. You sign it with `foundation`.

It is there so that later screens look like the first ones: Claude is told to build them from this page, and the reviews compare them with it.

## What it works with

None of these is needed.

| With | How |
|---|---|
| [Superpowers](https://github.com/obra/superpowers) | After the handoff it plans and builds. The last checks of this plugin come after it. Tried with plans for three projects, not with a whole build |
| [Product Superpowers](https://github.com/guhcostan/product-superpowers) | It goes first. Its approved stories are taken over and not asked for again. Tried in the same way |
| Claude Design | It can draw the prototype, as a private artifact in your account. It needs a paid plan. You can also use another tool, a designer or pictures, or let Claude draw HTML pages in the project. See [Claude Design](docs/claude-design-integration.md), also for what was tried |
| Playwright, Vitest and Jest | The result of a check is computed from the report of your own tests. See [browser](docs/browser-checks.md) and [unit tests](docs/unit-test-reports.md) |
| GitHub Actions | A [check](docs/ci.md) that you add as a workflow. For each pull request it finds changed UI files that no approved design or current check covers. By default it only warns |

## What is not covered or not proven

- **Whether work with the plugin is better than without is not measured yet.** Three of our four sets of tasks are not run, and in trial runs of two of
  them both sides solved everything, so these tasks are probably too easy to show a difference. The fourth asks if Claude finds the right skill by
  names and descriptions, with 60 short requests, once each, on Claude Sonnet 5.6: of 30 that need a skill of this plugin, 29 led to a fitting one. It
  still counts as [failed](evals/results/README.md), because 1 of 12 requests for a server also led to one, where our rule allows none, as did 1 of
  18 near misses. The description of the skill that was wrongly taken, `api-integration`, was made clearer afterwards. This was not
  measured again.
- **No test with real users has taken place.** The usability tests in our trials were simulated, and nobody used a screen reader.
- **It is still not shown that the look is better than plain Claude's.** One person compared pairs of screens, all made by Claude Sonnet 5.6, without
  knowing which side had made which. In six pairs they would rather have had plain Claude's three times and ours twice, and one pair was the same. Of
  twelve unnamed designs, nine of them ours, they said as a whole: too much picture. We then changed how much picture a screen gets, and they judged a
  seventh pair in five pictures: an app in which agents write code, with a screen for its jobs and one for building a workflow. They preferred ours on
  three (jobs, building, a failed job) and plain Claude's on two (a workflow that cannot be turned on, building on the phone). They gave no answer for
  the whole. They liked plain Claude's colors more, and to them neither side felt much like AI.
- **Even that says little about our rules for the look.** There was one run for each side, and both could read remarks of that person, also that they
  wanted to compare. Our run drew only the screen with the jobs in three directions, chose the one that an agent had drawn freely, without those
  rules, and derived the other screen from it. In real work you name products that you like and choose yourself: nobody has compared that. Afterwards
  we changed the rules once more, because of the two lost pictures among other things, and that is not tried.
- **It costs more.** Up to the prototype, and counting all agents but the strangers who looked at the pictures, our side used almost twice as many tokens as plain Claude
  in the first six pairs, and 1.7 times as many in the seventh (346,000 against 203,000).
- **Layouts for wide windows** were weak in our first example. It is not proven that they are good now.
- **Frameworks:** only React with Vite has a [profile](profiles/react-vite/README.md) of its own rules. In other projects Claude goes by your code. The checks
  in a browser are for the web. There are none for native apps.
- **Servers, payments and legal texts** are not made here. The playbooks say when to settle who does it.
- **Accessibility:** the review gives a result for each criterion of WCAG 2.2 A and AA. It names what a person still has to try, and never says that
  the app conforms.
- **Systems:** the plugin ran inside Claude Code on Windows only. Its own tests also run on Linux and macOS.

## The command line

You rarely need it: Claude runs it for you. In this documentation `ux` stands for:

```text
node "<plugin folder>/scripts/ux.cjs"
```

`<plugin folder>` is the full path of the folder you cloned. You can define `ux` for the terminal you have open. In Bash or Zsh:

```bash
ux() { node "<plugin folder>/scripts/ux.cjs" "$@"; }
```

In PowerShell:

```powershell
function ux { node "<plugin folder>/scripts/ux.cjs" @args }
```

| Command | What it does |
|---|---|
| `ux status` and `ux status <feature>` | Shows which checkpoints have passed, what is missing and what to do next |
| `ux lint <feature>` | Looks for mistakes in the files, such as a screen that does not say what it shows when loading fails |
| `ux render project`, `ux lint project` | Writes the values onto the page with the whole system, and names what is missing on it |
| `ux help` | Lists all commands |

## Update

**Work finished with 0.1.0 can open again, and a new product always does.** Read [what to do](docs/release-notes.md#when-you-update-from-010) first.
Then, in the folder that holds `ux-superpowers`:

```bash
git -C ux-superpowers pull
```

Start a new session. If you use the CI check, change the commit in its workflow too.

## Uninstall

```bash
claude plugin uninstall ux-superpowers@ux-superpowers
claude plugin marketplace remove ux-superpowers
```

Then you can delete the folder you cloned. In each project that used the plugin these stay: `docs/ux-superpowers/` with your record, `.ux-superpowers/`,
which is local and can go at any time, and the CI workflow if you added one. Without the first, that check fails, so remove both together.

## Read on

- [Hooks](docs/hooks.md): what each one does, what it cannot stop, how to turn it off
- [Configuration](docs/configuration.md): every setting
- [CI check](docs/ci.md): setup and rules
- [File formats](skills/orchestration/using-ux-superpowers/references/file-formats.md): how to write requirements, screens and components
- [The example app](examples/room-booking/README.md): a redesign from an old screen to checked React code. Agents did the work and the reviews; the approvals are samples
- [Architecture](docs/architecture.md): why it works this way
- [Evaluation](evals/README.md): how it is measured what the plugin changes, and [what came out so far](evals/results/README.md)

To work on the plugin itself: `npm test` runs the tests. `npm run test:live` runs the plugin in the installed Claude Code
against a scripted model on your computer, without a login or costs.

## License

[MIT](LICENSE). See also the [third-party notices](THIRD_PARTY_NOTICES.md).
