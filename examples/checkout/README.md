# Example: a checkout with one approved feature

A small shop with two screens, "Pay" and "Receipt". The feature `checkout` has passed every checkpoint.

**The approvals and check results here are samples.** A script wrote them with the plugin's own code. No person
approved anything, and no test or review was run. `example-person`, `example-lead` and `example-reviewer` do not exist.
The sample approvals of a person say `"assurance": "local-prompt"`, as real ones do, although nobody typed anything.
A real local approval is a record of what happened in a session, not proof of who did it.

## Try it

You need Node 22 or later. Copy this folder somewhere else, so that your changes do not touch the original, and open a
terminal in the copy. Below, `ux` stands for:

```text
node "<plugin folder>/scripts/ux.cjs"
```

`<plugin folder>` is the folder of the plugin, the one that holds `scripts/`.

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
- `SCR-receipt-w3pi`, the screen
- `CMP-receipt-q2gv`, the design component
- `PROTO-receipt-u6hn`, the prototype
- `AC-receipt-f3dw`, the acceptance criterion
- `PCMP-receipt-v2cx`, the code component

Everything about paying, and the shared button and colour, stays `approved`.

Undo the change and every checkpoint passes again. An approval is bound to content, not to a time.

### Change one source file

In `src/checkout/receipt.js`, change `Paid` to `Paid in full`. Only `verified` changes, to `stale`: the three checks of
the code have to run again. No item loses its approval.

## What to look at

All paths below `docs/ux-superpowers/`:

| File | What it is |
|---|---|
| `config.json` | Which files count as UI |
| `project/` | What features share: the architecture, a colour, a button |
| `features/checkout/feature.json` | The type of change, the code it covers, its documents |
| `features/checkout/*.json` | The items and what each depends on (`deps`) |
| `features/checkout/decisions/` | The approvals. `covers` holds a hash of each approved item |
| `features/checkout/evidence/` | The check results, with hashes of what was checked |

The code is in `src/checkout/`. To approve a change for real, run `ux request checkout structure`. Then type the command
that it shows in a Claude Code session that has the plugin and was started in your copy.
