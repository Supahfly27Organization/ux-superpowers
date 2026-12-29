---
name: ux-blueprint
description: "Use when a brief and requirements exist and it is not yet decided which screens there are, who sees them and what each shows in every state."
---

# UX blueprint

Decide which screens there are and what each one shows, before anybody decides how it looks.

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
   | Roles | Who sees and may do what. One line is enough if everyone is equal |
   | Data | What each screen needs, where it comes from, and how old it may be |
   | Wireframes | One for each screen, as text |
   | Open | Questions that only a person can answer, each with what you assumed |

3. Draw each wireframe with characters in a code block, for the first platform of the brief. Real words and realistic data, in the
   order in which they are read. The most important thing is the biggest and comes first. No colors, no typefaces, no icons
   described.
4. Draw the hardest state too: the one in which the person came for something and cannot have it. Show what they can do instead,
   such as when it will be possible.
5. Give each `SCR` node all ten states. For each one ask what really causes it here, then write what the person sees, what they can
   do next, and what happened to what they had already done. `notApplicable` needs a reason in the product, not "not needed".
6. Then mix them. Take what a person can already have, such as a booking, a typed text or a request on its way, and go through the
   states again: the list fails, they press the way back, they reload, they start a second one, or it is changed elsewhere, as in
   another program. Can they still find what they have, and is what the screen says still true? Write each answer into the state that
   it belongs to.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 4 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#4-structure). A finished one:
[example](references/example.md).

- `blueprint.md`, listed in `feature.json` with the brief in its `deps`.
- `screens.json`: one `SCR` node for each screen, with `priority`, `roles` and `states`. Its `deps` name every `REQ` or `US` that it
  serves, and the shared components that it uses.

Main session: `ux lint <feature>`, then `ux status <feature>`. When only the approval is missing: `ux request <feature> structure`.

## Done when

- Every requirement in scope is in the `deps` of a screen, and every screen serves one.
- Each state names something that can happen in this product, and what the person can do next.
- The wireframes contain every action that a state mentions.
- For everything that a person can have or be waiting for, a state says how they find it again after going back and after a reload.
- `ux lint` has no error, and `structure` waits only for the approval.

## Stop when

- A requirement needs data that nobody has. Ask where it comes from.
- Two requirements contradict each other. Ask which one holds.
- The screens need an ability that no requirement names. Propose the requirement under Open, do not build it in silently.
