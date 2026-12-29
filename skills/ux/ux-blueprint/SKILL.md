---
name: ux-blueprint
description: "Use when a brief and requirements exist and it is not yet decided which screens there are, who sees them and what each one is for."
---

# UX blueprint

Decide which screens there are, for whom and why, before anybody decides what happens on them.

## Needs

- **`brief.md` and `REQ` nodes:** required. Without them, stop and name the skill `ux-brief`. In a new product the brief is signed
  first: `ux status <feature>` shows `brief` as `passed` or `waived`.
- **`US` nodes:** optional. Without them, take the roles from the brief.
- What the project already has: its screens, its navigation, its shared components. Change an existing screen rather than add one.

## Do

1. For each requirement in scope, write down what the person knows, decides and does. A screen is a place where one decision is
   made. Try it with one screen first, and add another only for a decision that does not fit there. Say why each one exists.
2. Write `blueprint.md` with these parts:

   | Part | Holds |
   |---|---|
   | Way through | From what brings the person here to the moment they are done, also when it goes wrong. One line for each step |
   | Screens | A table: screen, the one question it answers, requirements, roles, priority, needs first |
   | Roles | Who sees and may do what, and at which device they do it. One line is enough if everyone is equal |
   | Data | What each screen needs, where it comes from, how old it may be, and how much of it there is |
   | Open | Questions that only a person can answer. Each with what you assumed, or that nothing is assumed |

3. Under Open, mark each question whose answer adds, removes or moves a part of a screen: nobody draws that screen before it is answered. Do
   not assume an answer where people disagree.

A small change of one existing screen needs one line for each part.

What a screen shows in its states and how it behaves comes from the skill `interaction-design`, what stands where from `wireframe-design`. Do
not write it here a second time.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 4 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#4-structure). A finished one:
[example](references/example.md).

- `blueprint.md`, listed in `feature.json` with the brief in its `deps`.
- `screens.json`: one `SCR` node for each screen, with `priority` and `roles`. Its `deps` name every `REQ` or `US` that it serves, and
  the shared components that it uses. It has no `states` yet, so `ux lint` still reports them as missing.

Main session: `ux status <feature>`. Then load `interaction-design` and after it `wireframe-design`. Where a look is still to be
chosen, `visual-design` comes between them. With several screens or roles, also `information-architecture`, and `user-flow-design` for a way with choices and failures. `structure` is signed when all of that is done.

## Done when

- Every requirement in scope is in the `deps` of a screen, and every screen serves one.
- Every screen has a reason, `roles` and a `priority`.
- For each role it is known at which device it works, or it stands under Open.
- `ux lint` has no error but the missing states and wireframes.

## Stop when

- A requirement needs data that nobody has. Ask where it comes from.
- Two requirements contradict each other. Ask which one holds.
- The screens need an ability that no requirement names. Propose the requirement under Open, do not build it in silently.
