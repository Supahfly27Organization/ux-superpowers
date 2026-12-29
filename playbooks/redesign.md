# Playbook: a redesign

## When

Screens that exist get a better structure, a better way through, or another look. The audit comes first. Then create the
work with `--type redesign`. The person signs twice, or three times if something shared changes, and once more for an old feature that keeps some of its screens.

A skill that ends with a review or a request that has a row of its own here waits for that row.

One small fault is a bug fix. Something that people could not do before is a [feature](new-feature.md).

## What is wrong today

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 1 | [Audit](audit.md) of the screens in question, as a feature of its own | all | Main session, with the reviewers | Findings, the worst first | Says which to solve, and what has to stay as it is |

If the person has findings already, such as from an earlier audit, take those. A finding stays open in its audit until somebody records
there that it is solved. Do that after row 25: `ux finding <audit> --id <finding-id> --status fixed`.

## The new structure

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 2 | `frontend-architecture`, if the project has no such document | frontend | `frontend-architect` | How the code is made today | Answers what is open |
| 3 | `design-system` | ux | `ui-designer` | The tokens and components that the code has, and `project/system.html`, which shows them | Decides which of two stays |
| 4 | `ux-research`, if there are messages, interviews or figures about users that nobody has summed up | ux | `ux-researcher` | `research.md` | Hands over the data |
| 5 | `ux-brief` | ux | Main session with the person, or `ux-architect` | `brief.md`: which findings it solves, how to see that, what stays. And the requirements | Answers questions. May the look change? |
| 6 | `ux-blueprint` | ux | `ux-architect` | Which screens change, go or are added | Answers what is open |
| 7 | `information-architecture`, if people find something elsewhere afterwards | ux | `ux-architect` | The new menu, and what happens to old addresses | – |
| 8 | `user-flow-design`, if the steps change | ux | `ux-architect` | The new way to the goal | – |
| 9 | `interaction-design` | ux | `ux-architect` | What each screen shows and does in every state and window | – |
| 10 | `wireframe-design` | ux | `ux-architect` | Grey pages: what stands where | – |
| 11 | `visual-design`, only if the look may change | ux | Main session with the person, or `ui-designer` | Three directions on the hardest screen, then `personality.md` | Chooses. That is no signature |
| 12 | `design-system` again, after a new look or if the wireframes need a shared part that is missing | ux | `ui-designer` | The changed tokens and components, and `project/system.html` | – |
| 13 | Signature, if something shared is new or changed | all | Main session | What all features share | Signs `foundation` |
| 14 | Signature | all | Main session | The changed screens | Signs `structure`, with the brief in it |

- **Until rows 11 and 12 are done, go by the rows.** `ux status` does not know that the look may change, and can ask too early.
- **Large redesigns go in parts,** each as a feature of its own. The look is chosen
  once, with the first part.
- **A changed token or component also changes screens that nobody redesigns.** Name them to the person before they sign `foundation`.
- **If somebody outside draws,** the request carries nothing of the app by itself. Tell the person to add pictures of two or three existing
  screens and of `project/system.html`, and to say what may change in them.

## The feature that these screens come from

The old feature still claims the code, so in `block` `ux check` refuses the redesign. It takes the code over after its handoff has passed (row
20) and before the code (row 21). Only the files in its `PCMP` nodes can be taken over.

- **Nothing of the old feature is left:** delete its folder.
- **Some of its screens stay:** in the old folder,
  - take the files out of the `PCMP` nodes, and remove empty ones and the `AC` nodes of the redesigned screens;
  - let `sources` match only the code that stays;
  - mark each requirement without an `AC` as `"outOfScope": true`. The person signs `structure` again;
  - have an agent sign `handoff` again, and after row 25 run the checks again.

## From the texts to the running app

Reviews need pictures of every screen, and the last rows an app that runs. Find out early whether you can make both, and ask the person
for what has to be installed. Agree who builds what the server lacks: no skill here does.

With Superpowers installed, the handoff goes to superpowers:brainstorming, and its plan leads `design-to-code`. The rows after
it stay: [order](../skills/orchestration/using-ux-superpowers/references/other-frameworks.md).

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 15 | `ux-writing` | ux | `ux-content-designer` | `COPY`: every text, in the voice of the product | – |
| 16 | `prototype-design` | ux | `ui-designer` | A prototype to click through, with every state, narrow and wide | Says once who draws: Claude Design, another tool, or Claude here |
| 17 | `usability-testing`, if people can try it or a wrong turn would cost them something | ux | `ux-reviewer` | What real people did, or a walk-through that is marked as simulated | Is asked once for people. Without any now, do the walk-through |
| 18 | `ux-critique` | ux | `ux-reviewer` | Findings and a verdict: is it clear, does it look right? | – |
| 19 | `accessibility-review` | ux | `ux-qa` | Findings and a verdict: can everybody use it? | Signs `design`, when both reviews have passed |
| 20 | `ux-handoff` | ux | `ux-architect` | `handoff.md`: criteria to test, components with their files, what the server answers | Nothing: an agent signs the handoff, unless `config.json` names a person |
| 21 | `design-to-code`, with `component-development`, `client-state-management` and `api-integration` where they are needed | frontend | `frontend-developer` | The code with its tests | Decides only where the design has a gap |
| 22 | `frontend-performance`, if something is slow or a limit in time was agreed | frontend | `frontend-developer` | Measurements before and after | – |
| 23 | `frontend-testing` | frontend | `frontend-qa` | The result of all tests | – |
| 24 | Review of the code | all | `frontend-reviewer` | Findings and a verdict | – |
| 25 | `ux-verification` | ux | `ux-qa` | The running app compared with the signed prototype | Hears what is still open. Nobody signs |
