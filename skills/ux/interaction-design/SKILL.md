---
name: interaction-design
description: "Use when the screens are known and it is open what each shows in every state, where the focus goes, what can be undone, and what a narrow, a medium and a wide window are for."
---

# Interaction design

Decide what each screen does when something happens, and what each window is for. Not how it looks.

## Needs

- **`SCR` nodes:** required. Without them, stop and name the skill `ux-blueprint`. Keep what they say, and add what is missing.
- **`FLOW` nodes:** optional. Each of their failures needs a state that shows it.
- `brief.md` and `blueprint.md`: what the system can take back, who else acts at the same time, how much there is of everything, and who sits
  at which device.

For a small change of an existing screen, write about what changes, and say that the rest stays.

## Do

### States

1. Give each `SCR` node all ten states. What really causes it here? What does the person see, what can they do next, and
   what happened to what they had already done? `notApplicable` needs a reason in the product, not "not needed".
2. Then mix them. Take what a person can already have, such as a typed text or a request on its way, and go through the states again: the
   list fails, they go back, they reload, they start a second one, somebody else changes it. Do they still find what they have, and is
   what the screen says still true? Write each answer into its state.

### Behavior

Write the field `behavior` with five parts, one sentence for each case. A part that has nothing to say gets `notApplicable` with its reason.

3. `focus`: go through every change that takes away, covers or replaces the place where the person was, or puts something new before them.
   Say on which element the focus is afterwards. Often forgotten: something closes, the pressed button is gone, an answer arrives
   while the person is elsewhere. "It stays" is an answer too.
4. `keyboard`: only what the browser does not do by itself, such as what Escape and Enter do, or arrow keys in a part of your own. For
   everything that needs hovering or dragging, name the way without it.
5. `feedback`: for each press that asks the server, what changes at once, where the result is said, how long that stays, and what a screen
   reader announces. Say what is shown when no answer comes.
6. `undo`: for each action that takes something away or replaces it, one of these, with the reason:
   - the system can bring it back: do it at once and offer the way back, and say how long;
   - it cannot: ask before, name the thing and what goes with it, and give the button the name of the action;
   - it costs nothing to do again: neither.
7. `responsive`: three texts, `narrow`, `medium` and `wide` (about 360, 768 and 1280 pixels). First say who uses which one, and what they do
   there. Then:
   - `narrow`: the order, and what waits behind a press.
   - `medium` and `wide`: how the content is arranged, and **what the extra room is for**: things side by side that people compare, a list
     beside its detail, more columns, more rows, or something open that waits behind a press in the narrow one. "The same, wider" is no
     answer. A narrow column can be one, with the reason why more would not help here.
   - Decide `medium` by itself: neither a phone that was spread out nor a desk that was squeezed.
   - Say in numbers what the first screen shows, such as how many of the things that people look through.
   - The order of reading is the same in all three. The keyboard follows it.

Times, limits and amounts come from the brief. One that you chose is an assumption: say so in your answer.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 4 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#4-structure). A finished one:
[example](references/example.md).

- `screens.json`: the fields `states` and `behavior` of each `SCR` node. Leave its ID, title, `deps`, `roles` and `priority` alone.

Say each thing once: what the person sees in `states`, what moves and answers in `behavior`. No colors, sizes or components. Questions, assumptions and a failure of a `FLOW` that no state can show go into your answer.

Main session: `ux lint <feature>`. Then draw the screens with the skill `wireframe-design`.

## Done when

- `ux lint` has no error, and no note about a missing `behavior`.
- For each press, dialog and answer that `states` names, `focus` says where the person is afterwards.
- For everything that a person can have or wait for, a state says how they find it again after going back and after a reload.
- Each action that takes something away has an undo, or a question before it, or a reason for neither.
- `medium` and `wide` each name something that the smaller window does not show at once, or the reason why nothing is added.

## Stop when

- Nobody knows what the system does in a case that decides between undo and asking. Ask, and say what you would assume.
- A state needs a screen or an ability that no requirement names. Propose it for `ux-blueprint`.
- Two documents contradict each other. Ask which holds.
