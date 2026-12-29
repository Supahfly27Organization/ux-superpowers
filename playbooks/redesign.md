# Playbook: a redesign

## When

Screens that exist get a better structure, a better way through, or another look. The audit comes first, so that the work starts from what
is wrong and not from taste. Then create the work with `--type redesign`. The person signs twice, or three times if something shared changes.

One small fault is a bug fix. Something that people could not do before is a [feature](new-feature.md).

## What is wrong today

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 1 | [Audit](audit.md) of the screens in question, as a feature of its own | all | Main session, with the reviewers | Findings, the worst first | Says which to solve, and what has to stay as it is |

If the person has findings already, such as from an earlier audit, take those.

## The new structure

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 2 | `frontend-architecture`, if the project has no such document | frontend | `frontend-architect` | How the code is made today | Answers what is open |
| 3 | `design-system` | ux | `ui-designer` | The tokens and components that the code has | Decides which of two stays |
| 4 | `ux-research`, if there are messages, interviews or figures about users | ux | `ux-researcher` | `research.md` | Hands over the data |
| 5 | `ux-brief` | ux | Main session with the person, or `ux-architect` | `brief.md`: which findings it solves, how to see that, what stays. And the requirements | Answers questions. May the look change? |
| 6 | `ux-blueprint` | ux | `ux-architect` | Which screens change, go or are added | Answers what is open |
| 7 | `information-architecture`, if people find something elsewhere afterwards | ux | `ux-architect` | The new menu, and what happens to old addresses | – |
| 8 | `user-flow-design`, if the steps change | ux | `ux-architect` | The new way to the goal | – |
| 9 | `interaction-design` | ux | `ux-architect` | What each screen shows and does in every state and window | – |
| 10 | `wireframe-design` | ux | `ux-architect` | Grey pages: what stands where | – |
| 11 | `visual-design`, only if the look may change | ux | Main session with the person, or `ui-designer` | Three directions on the hardest screen, then `personality.md` | Chooses. That is no signature |
| 12 | `design-system` again, only after a new look | ux | `ui-designer` | The changed tokens and components, and `project/system.html` | – |
| 13 | Signature, if something shared is new or changed | all | Main session | What all features share | Signs `foundation` |
| 14 | Signature | all | Main session | The changed screens | Signs `structure`, with the brief in it |

- **Large redesigns go in parts,** such as one area of the app after the other, each as a feature of its own. The look is chosen
  once, with the first part.
- **A changed token or component also changes screens that nobody redesigns.** Name them to the person before they sign `foundation`.
- **If somebody outside draws,** the request carries nothing of the app by itself. Tell the person to add pictures of two or three existing
  screens, and to say what may change in them.

## From the texts to the running app

Reviews need pictures of every screen, and the last rows an app that runs. Try both early. Agree who builds what the server lacks: no
skill here does.

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 15 | `ux-writing` | ux | `ux-content-designer` | `COPY`: every text, in the voice of the product | – |
| 16 | `prototype-design` | ux | `ui-designer` | A prototype to click through, with every state, narrow and wide | Says once who draws: Claude Design, another tool, or Claude here |
| 17 | `usability-testing`, if people can try it or a wrong turn would cost them something | ux | `ux-reviewer` | What real people did, or a walk-through that is marked as simulated | Finds the people |
| 18 | `ux-critique` | ux | `ux-reviewer` | Findings and a verdict: is it clear, does it look right? | – |
| 19 | `accessibility-review` | ux | `ux-qa` | Findings and a verdict: can everybody use it? | Signs `design`, when both reviews have passed |
| 20 | `ux-handoff` | ux | `ux-architect` | `handoff.md`: criteria to test, components with their files, what the server answers | Nothing: an agent signs the handoff, unless `config.json` names a person |
| 21 | `design-to-code`, with `component-development`, `client-state-management` and `api-integration` where they are needed | frontend | `frontend-developer` | The code with its tests | Decides only where the design has a gap |
| 22 | `frontend-performance`, if something is slow or a limit in time was agreed | frontend | `frontend-developer` | Measurements before and after | – |
| 23 | `frontend-testing` | frontend | `frontend-qa` | The result of all tests | – |
| 24 | Review of the code | all | `frontend-reviewer` | Findings and a verdict | – |
| 25 | `ux-verification` | ux | `ux-qa` | The running app compared with the signed prototype | Hears what is still open. Nobody signs |
