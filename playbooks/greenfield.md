# Playbook: a new product

## When

Nothing exists yet. Create the first part with `--type greenfield`, each later one with
`--type feature`. The person chooses the look once, signs four times for the first part and twice for each later one, more often if the
[system changes](new-feature.md#the-structure).

A skill that ends with a review or a request that has a row of its own here waits for that row.

## The goal, once

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 1 | `ux-research`, if there are messages, interviews or figures about users that nobody has summed up | ux | `ux-researcher` | `research.md` | Hands over the data |
| 2 | `ux-brief` | ux | Main session with the person, or `ux-architect` | `brief.md`, with the parts of the product | Answers questions, then signs `brief` |

**Cut the product into parts, in the brief under Scope.**

- A part is what somebody can do from start to finish, on a few screens, and try when it is built: a cart.
- First comes a part that the product is nothing without, with a screen that is hard enough to judge a look by.
- What it needs from a later part, such as an account, the brief assumes.
- Name what is no screen and comes from elsewhere: the server, a contract for payments, legal texts, hosting.

The brief covers the whole product and is signed in the first part. Create only that one.

## The first part, as an unsigned draft

**From row 8 on, you need pictures of pages.** If this session has no browser tool, give the person the commands and wait
for a yes: `npm init -y`, `npm install --save-dev @playwright/test`, `npx playwright install chromium`. A `package.json` is no UI
code. Rows 3 to 7 can go on meanwhile.

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 3 | `ux-brief`, its step about requirements | ux | `ux-architect` | Requirements of this part | – |
| 4 | `ux-blueprint` | ux | `ux-architect` | Which screens there are, for whom and why | Answers what is open |
| 5 | `information-architecture` | ux | `ux-architect` | The main menu of the whole product, and the ways to these screens | – |
| 6 | `user-flow-design` | ux | `ux-architect` | The way to the goal, with everything that can fail | – |
| 7 | `interaction-design` | ux | `ux-architect` | What each screen shows and does in every state and window | – |
| 8 | `visual-design`, on the hardest of these screens | ux | Main session with the person, or `ui-designer` | Three directions, one drawn freely, then `personality.md` | Names products they like and dislike, then chooses. That is no signature |
| 9 | `wireframe-design` | ux | `ux-architect` | Grey pages, in the chosen arrangement | – |
| 10 | `ux-writing` | ux | `ux-content-designer` | First texts, in the voice that the brief asks for | – |

The menu already names the later parts, with an address as target. Otherwise each of them reopens this `structure`. Row 7 says what
people see behind such an entry until its part is built.

The wireframes draw the arrangement of the chosen direction. Without a person the choice stays open, or is marked as an agent's.

## The system, once

The screens wait for the shared components, so both are signed here.

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 11 | `design-system` | ux | `ui-designer` | Tokens, components, and `project/system.html`, the page that shows them all | – |
| 12 | `frontend-architecture` | frontend | `frontend-architect` | `frontend-architecture.md` | Answers what is open |
| 13 | Signature | all | Main session | The look, the system and the architecture as one. Before that, each screen gets the shared components it uses into its `deps` | Signs `foundation` |
| 14 | Signature, directly after it | all | Main session | The screens of the first part | Signs `structure` |

A brand or a design system that exists replaces row 8. Row 15 then gives the texts the voice of `personality.md`: say in its task that
they are drafts and not approved.

**The empty app is the start of row 21, not earlier.** Before the handoff it counts as UI code without a design.

## From the texts to the running app

Reviews need pictures of each state narrow and wide, the default and the hardest one also at 768. The last rows need
an app that runs. Ask the person early to install what is missing. Agree who builds what the server lacks: no skill here does.

With Superpowers installed, the handoff goes to superpowers:brainstorming, and its plan leads `design-to-code`. The rows after
it stay: [order](../skills/orchestration/using-ux-superpowers/references/other-frameworks.md).

| Step | Skill | Module | Who | What comes out | The person |
|---|---|---|---|---|---|
| 15 | `ux-writing` | ux | `ux-content-designer` | `COPY`: every text, in the voice of the product | – |
| 16 | `prototype-design` | ux | `ui-designer` | A prototype to click through, with every state, narrow and wide | Says once who draws: Claude Design, another tool, or Claude here |
| 17 | `usability-testing`, if people can try it or a wrong turn would cost them something | ux | `ux-reviewer` | What real people did, or a walk-through that is marked as simulated | Is asked once for people. Without any now, do the walk-through |
| 18 | `ux-critique` | ux | `ux-reviewer` | Findings and a verdict: is it clear, does it look right? | – |
| 19 | `accessibility-review` | ux | `ux-qa` | Findings and a verdict: can everybody use it? | Signs `design`, when both reviews have passed |
| 20 | `ux-handoff` | ux | `ux-architect` | `handoff.md`: criteria to test, components with their files, what the server answers | An agent signs, unless `config.json` names a person |
| 21 | `design-to-code`, with `component-development`, `client-state-management` and `api-integration` where needed | frontend | `frontend-developer` | The code with its tests | Decides about gaps and what cannot be built as drawn |
| 22 | `frontend-performance`, if something is slow or a limit in time was agreed | frontend | `frontend-developer` | Measurements before and after | – |
| 23 | `frontend-testing` | frontend | `frontend-qa` | The result of all tests | – |
| 24 | Review of the code | all | `frontend-reviewer` | Findings and a verdict | – |
| 25 | `ux-verification` | ux | `ux-qa` | The running app compared with the signed prototype | Hears what is still open. Nobody signs |

## Each later part

Follow the [playbook for a feature](new-feature.md), also while the part before is being built.

- **Brief:** a few lines, with a link to the brief of the product.
- **Look:** nobody chooses again.
- **System:** use what `project/system.html` shows. What is missing is added before `structure` is signed: see "Shared components" there.
