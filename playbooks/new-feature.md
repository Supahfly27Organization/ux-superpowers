# Playbook: a new screen or ability

## When

An app exists and people get something new in it. So does a later part of a new product. Create it with `--type feature`. The person
signs twice, more often if something shared is new or changes.

A skill that ends with a review or a request that has a row of its own here waits for that row.

A fix that only restores what was intended is no feature. Many changes to screens that exist are a [redesign](redesign.md).

## A small feature: several rows in one go

One or two screens, in an app that has its look and its components: then this is the rule, not an agent for each row.

- **Structure, rows 5 to 10:** you, or one `ux-architect` for all of them. Then the person signs `structure`.
- **Design, rows 11 and 12:** you write the texts and draw the prototype together.
- **Reviews, rows 14 and 15:** two new agents, at the same time. Then the person signs `design`.
- **Code, rows 16, 17 and 19:** you write the handoff and sign it with `ux approve`. Then you, or one `frontend-developer`, write the code
  with a test for each criterion. That settles row 19, also without its skill. Only if people can act while a screen waits for an answer,
  `frontend-qa` does it. With Superpowers installed, its plan writes the code instead, as one task, and row 19 is settled too.
- **Checks, rows 20 and 21:** two new agents.

Load the skill of each row and write its files: they decide what a later change reopens. Run `ux lint` and `ux status` once at the end of
a block. If a third screen or a new shared component turns up, go on row by row.

## Once for the project

Skip what exists. `ux status` asks for the architecture only at `handoff`.

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 1 | `frontend-architecture`, if the project has no such document | frontend | `frontend-architect` | How the code is made today | Answers what is open |
| 2 | `design-system`, if several features will follow or the code has the same thing twice | ux | `ui-designer` | The tokens and components that the code has, and `project/system.html`, which shows them | Decides which of two stays |
| 3 | Signature, if one of the two is new or changed | all | Main session | What all features share | Signs `foundation` |

## The structure

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 4 | `ux-research`, if there are messages, interviews or figures about users that nobody has summed up | ux | `ux-researcher` | `research.md` | Hands over the data |
| 5 | `ux-brief` | ux | Main session with the person, or `ux-architect` | `brief.md`, a few lines, and the requirements. Approved stories are taken over | Answers questions |
| 6 | `ux-blueprint` | ux | `ux-architect` | Which screens are new or change. One is often enough | Answers what is open |
| 7 | `information-architecture`, if there are several screens or an entry in a menu | ux | `ux-architect` | Where people find them | – |
| 8 | `user-flow-design`, if there are choices or something can fail on the way | ux | `ux-architect` | The way to the goal | – |
| 9 | `interaction-design` | ux | `ux-architect` | What each screen shows and does in every state and window | – |
| 10 | `wireframe-design` | ux | `ux-architect` | Grey pages. For a small change only the part that changes | Signs `structure`, with the brief in it |

Leave out a row with "if" that does not apply, without asking, and say which.

**Shared components.** Before `structure` is signed, compare the wireframes with `project/system.html`, if there is one. If a part is
missing that a second screen could use, add it with `design-system`, say why no other does, and name it in the `deps` of the
screen. Then the person signs `foundation` and `structure`, in this order. A changed shared part reopens the
`structure` of every feature that uses it, and its `design` and `handoff` if they were signed.

**The look is not chosen again.** A wish for another look is a redesign.

**If somebody outside draws,** the request shows nothing of the app. Tell the person to add pictures of two or three
screens, those closest to the new one and one with the menu, and of `project/system.html`.

## From the texts to the running app

Reviews need pictures of each state narrow and wide, the default and the hardest one also at 768. The last rows need
an app that runs. Ask the person early to install what is missing. Agree who builds what the server lacks: no skill here does.

With Superpowers installed, the handoff goes to superpowers:brainstorming, and its plan leads `design-to-code`. The rows after
it stay: [order](../skills/orchestration/using-ux-superpowers/references/other-frameworks.md).

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 11 | `ux-writing` | ux | `ux-content-designer` | `COPY`: every text, in the voice of the product | – |
| 12 | `prototype-design` | ux | `ui-designer` | A prototype to click through, with every state, narrow and wide | Says once who draws: Claude Design, another tool, or Claude here |
| 13 | `usability-testing`, if people can try it or a wrong turn would cost them something | ux | `ux-reviewer` | What real people did, or a walk-through that is marked as simulated | Is asked once for people. Without any now, do the walk-through |
| 14 | `ux-critique` | ux | `ux-reviewer` | Findings and a verdict: is it clear, does it look right? | – |
| 15 | `accessibility-review` | ux | `ux-qa` | Findings and a verdict: can everybody use it? | Signs `design`, when both reviews have passed |
| 16 | `ux-handoff` | ux | `ux-architect` | `handoff.md`: criteria to test, components with their files, what the server answers | An agent signs, unless `config.json` names a person |
| 17 | `design-to-code`, with `component-development`, `client-state-management` and `api-integration` where needed | frontend | `frontend-developer` | The code with its tests | Decides about gaps and what cannot be built as drawn |
| 18 | `frontend-performance`, if something is slow or a limit in time was agreed | frontend | `frontend-developer` | Measurements before and after | – |
| 19 | `frontend-testing` | frontend | `frontend-qa` | The result of all tests | – |
| 20 | Review of the code | all | `frontend-reviewer` | Findings and a verdict | – |
| 21 | `ux-verification` | ux | `ux-qa` | The running app compared with the signed prototype | Hears what is still open. Nobody signs |
