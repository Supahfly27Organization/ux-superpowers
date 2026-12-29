# Playbook: an audit

## When

Somebody wants to know how good a UI is. An audit changes nothing: no code, no design, no token. It has no checkpoints, and nobody signs.

## The steps

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 1 | Prepare | all | Main session | One `SCR` node for each screen, and pictures of each state that can be reached, narrow and wide, the default and the hardest one also at 768 | Says which screens, and what worries them |
| 2 | `ux-research`, if there are complaints or figures | ux | `ux-researcher` | `research.md`: what people really stumble over | Hands over the data |
| 3 | `ux-critique` | ux | `ux-reviewer` | Findings: is it clear, does it look right? | – |
| 4 | `accessibility-review` | ux | `ux-qa` | Findings: can everybody use it? | – |
| 5 | `usability-testing`, if the question is where people get stuck | ux | `ux-reviewer` | What real people did, or a walk-through that is marked as simulated | Is asked once for people. Without any now, do the walk-through |
| 6 | Record and report | all | Main session | The findings, the worst first, each with what people notice | Decides what happens with each |

- Create it with `ux feature <name> --title <title> --type audit`. How to write the nodes by hand:
  [other types of work](../skills/orchestration/using-ux-superpowers/references/file-formats.md#other-types-of-work).
- Rows 3 to 5 can run at the same time, but only one of them may start the app. The reviewers see the screens and not your opinion.
- Record the findings only, no verdict: no checkpoint asks for one here.
- One round. Leave out what a review skill says about correcting and reviewing again: that is later work.
- Say what nobody looked at, such as a state that could not be reached.

## Afterwards

Fix nothing in the same step, also when it is small. Propose the next work for what the person wants solved:

- something is broken: a bug fix, `--type bugfix`
- something is missing: a [feature](new-feature.md)
- several screens do not work or do not fit together: a [redesign](redesign.md), which takes these findings as its row 1

Once that work has solved a finding, record it here: `ux finding <audit> --id <finding-id> --status fixed`.
