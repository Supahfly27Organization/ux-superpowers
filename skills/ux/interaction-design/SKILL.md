---
name: interaction-design
description: "Use when the screens are known and it is open what each shows in every state, where the focus goes, what can be undone, and what a narrow, a medium and a wide window are for."
---

# Interaction design

What each screen does when something happens, and what each window is for.

## Needs

- **`SCR` nodes:** required. Without them, stop and name the skill `ux-blueprint`.
- **`FLOW` nodes:** optional. Each of their failures needs a state that shows it.
- `brief.md` and `blueprint.md`: what the system can take back, who else acts at the same time, how much there is of everything, and
  who sits at which device.

For a small change of an existing screen, write what changes, and say that the rest stays.

## Do

### States

1. Give each `SCR` node all ten states. What causes it here? What does the person see, what can they do next, and
   what became of what they had done? `notApplicable` needs a reason in the product, not "not needed".
2. **Less on the screen.** Begin `default` with the one question that the screen answers at a glance, and what stays in sight for it.
   All else comes when asked for: say behind which press.
3. Then mix them. Take what a person can already have, such as a typed text or a request on its way, and go through the states again:
   the list fails, they go back, they reload, they start a second one, somebody else changes it. Do they still find what they have,
   and is the screen still true? Write each answer into its state.

### Behavior

Write the field `behavior` with five parts, one sentence for each case.

4. `focus`: go through every change that takes away, covers or replaces the place where the person was, or puts something new before
   them. Say where the focus is afterwards: also when something closes, the pressed button is gone, or an answer arrives while the
   person is elsewhere. "It stays" is an answer too.
5. `keyboard`: only what the browser does not do by itself, such as Escape, Enter, or arrow keys in a part of your own. For
   everything that needs hovering or dragging, name the way without it.
6. `feedback`: for each press that asks the server, what changes at once, where the result is said, how long that stays, what a
   screen reader announces, and what is shown when no answer comes.
7. `undo`: for each action that takes something away or replaces it, one of these, with the reason:
   - the system can bring it back: do it at once, offer the way back, and say how long;
   - it cannot: ask before, name the thing and what goes with it, and name the button by the action;
   - it costs nothing to do again: neither.
8. `responsive`: `narrow`, `medium` and `wide`, each with a text or a reason of its own: "phone first" is none. First say who uses
   which one for what. Then:
   - **What is in sight without a press, and what people compare there,** in numbers.
   - `medium` and `wide`: **what the extra room is for**: things that people compare, a list with its detail, or something open that
     waits behind a press in the narrow one. "The same, wider" is no answer. A narrow column can be one, with its reason. Decide
     `medium` by itself: neither a phone spread out nor a desk squeezed.
   - **Where it stands:** the order in `narrow`, the arrangement in the others. Where `visual-design` still has to choose a look (a
     new product without a brand, a redesign with a new look), leave it open: it is written here afterwards.
   - The order of reading is the same in all three. The keyboard follows it.

Times, limits and amounts come from the brief. One that you chose is an assumption: say so.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 4 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#4-structure). A finished one:
[example](references/example.md).

- `screens.json`: the fields `states` and `behavior` of each `SCR` node. Leave its ID, title, `deps`, `roles` and `priority` alone.

Say each thing once: what the person sees in `states`, what moves and answers in `behavior`. No colors, sizes or components. Questions,
assumptions and a `FLOW` failure that no state shows go into your answer.

Main session: `ux lint <feature>`. Then load `visual-design` if the look is still to be chosen, else `wireframe-design`.

## Done when

- `ux lint` has no error but the missing wireframes, and no note about a missing `behavior`.
- For each press, dialog and answer that `states` names, `focus` says where the person is afterwards.
- For everything that a person can have or wait for, a state says how they find it again after going back or a reload.
- Each action that takes something away has an undo, a question before it, or a reason for neither.
- `default` begins with the question the screen answers at a glance.
- `medium` and `wide` each name something that the smaller window does not show at once, or why nothing is added.

## Stop when

- Nobody knows what the system does where it decides between undo and asking. Ask, and say what you would assume.
- A state needs a screen or an ability that no requirement names. Propose it for `ux-blueprint`.
