# Example: a checkout with one approved feature

A small shop with two screens, "Pay" and "Receipt". The feature `checkout` has passed every checkpoint.

A checkpoint is a point that a change has to pass before it goes on. A feature like this one has four, in this order:
`structure` (requirements and screens), `design` (prototypes and design components), `handoff` (acceptance criteria and
code components) and `verified` (checks of the built code). `stale` means that a checkpoint had passed and something it
rests on has changed since, and `blocked` that an earlier checkpoint has to pass first.

**The approvals and check results here are samples.** A script wrote them with the plugin's own code. No person
approved anything, and no test or review was run. `example-person`, `example-lead` and `example-reviewer` do not exist.
The sample approvals of a person say `"assurance": "local-prompt"`, as real ones do, although nobody typed anything.
The sample of `ux-verification` names no Playwright report. `ux evidence` asks for one, because the feature has acceptance criteria.
A real local approval is a record of what happened in a session, not proof of who did it.

The prototypes and the code are kept short: they show each screen only in its default state, although `screens.json` says
what it shows in all of them, and the code has no styles. A real review would report that.

## Try it

You need Node 22 or later, and git for the last step. Copy this folder somewhere else, so that your changes do not touch the original, and open a
terminal in the copy. Below, `ux` stands for:

```text
node "<plugin folder>/scripts/ux.cjs"
```

`<plugin folder>` is the full path of the folder of the plugin, the one that holds `scripts/`. The [README of the plugin](../../README.md#the-command-line)
says how to define `ux` in a terminal.

```text
ux status checkout
```

All four checkpoints say `passed`.

### Change one requirement

In `docs/ux-superpowers/features/checkout/requirements.json`, change the title of `REQ-receipt-m4qa`, for example
`after a payment` to `after every payment`. Run `ux status checkout` again. `structure` is now `stale`, and the
checkpoints after it are `blocked`. The output names the first items to look at.

`ux status checkout --json` shows every item under `nodes`. These are no longer `approved`, because they depend on the
requirement, directly or through each other:

- `REQ-receipt-m4qa`, the requirement
- `US-receipt-d7lu`, its user story
- `FLOW-buy-x4rk`, the way through both screens
- `SCR-receipt-w3pi`, the screen
- `WIRE-receipt-wl3b`, its wireframe
- `CMP-receipt-q2gv`, the design component
- `PROTO-receipt-u6hn`, the prototype
- `AC-receipt-f3dw`, the acceptance criterion
- `PCMP-receipt-v2cx`, the code component

Everything else about paying, and the shared button and colour, stays `approved`.

Undo the change and every checkpoint passes again. An approval is bound to content, not to a time. For the next two steps, leave it in.

### Approve the change

```text
ux request checkout structure
```

This prints what the approval covers, the results of the reviews, the open findings and a line such as
`/ux-superpowers:approve k7q2mz`. The code is different each time.

Start Claude Code in your copy: `claude`, or `claude --plugin-dir "<plugin folder>"` if the plugin is not installed. Type the line as a message
of its own. A hook records the approval in `docs/ux-superpowers/features/checkout/decisions/`, and Claude tells you the result. In normal work Claude
runs `ux request` and shows you the line.

### See a refused edit

In `docs/ux-superpowers/config.json`, change `"warn"` to `"block"`. Then ask Claude:

```text
In src/checkout/receipt.js, change "Paid" to "Paid in full".
```

The hook refuses the edit. `structure` has passed again, but `handoff` is now `stale`: an acceptance criterion depends on the requirement you changed
and has to be checked again before anyone changes the code. With `"warn"`, the edit goes through and Claude gets a note.

### Change one source file

Start from a new copy of this folder. In `src/checkout/receipt.js`, change `Paid` to `Paid in full`. Only `verified` changes, to `stale`: the three checks of
the code have to run again. No item loses its approval.

### Let the CI check find it

A change through the shell or another editor gets past the hooks. `ux check` reads the difference in git, so it sees the
change whatever made it. Start from a new copy of this folder:

```text
git init
git add .
git commit -m "Start"
echo "// changed" >> src/checkout/receipt.js
git commit -am "Change the receipt"
ux check --base HEAD~1
```

The check prints a warning that names `src/checkout/receipt.js`: the feature `checkout` is not verified. It exits with 0,
because `config.json` says `"enforcement": "warn"`. With `"block"` the same finding is an error and the exit code is 1.
In a real project `--base` names the branch that the change will be merged into; see `docs/ci.md` in the plugin folder.

## What to look at

All paths below `docs/ux-superpowers/`:

| File | What it is |
|---|---|
| `config.json` | Which files count as UI |
| `project/` | What features share: the architecture, a colour, a button |
| `features/checkout/feature.json` | The type of change, the code it covers, its documents |
| `features/checkout/*.json` | The items and what each depends on (`deps`) |
| `features/checkout/screens.json` | The two screens. `states` says what each shows while loading, without a connection and so on, `behavior` where the focus goes and what a narrow and a wide window are for |
| `features/checkout/wireframes/` | What stands where, in grey: open the two pages in a browser. `wireframes.json` lists them |
| `features/checkout/flows.json` | The steps from the choice of tickets to the receipt, with what can fail |
| `features/checkout/handoff-notes.md` | What is decided and what is open, written by hand |
| `features/checkout/flows.md`, `handoff.md` | Pages for people, written by `ux render checkout`. Nobody signs or edits them |
| `features/checkout/decisions/` | The approvals. `covers` holds a hash of each approved item |
| `features/checkout/evidence/` | The check results, with hashes of what was checked |

The code is in `src/checkout/`.
