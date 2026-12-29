---
name: user-flow-design
description: "Use when it has to be worked out how a person gets from a goal to being done across steps or screens, with the choices, the other ways and what happens when something fails."
---

# User flow design

Write the way from a goal to its end as steps that a script can follow, so that no choice and no failure ends in nothing.

## Needs

- **`REQ` and `SCR` nodes:** required. Missing requirements: `ux-brief`. Missing screens: `ux-blueprint`.
- **`US` nodes:** optional. Without them, take the goal from the requirement.
- What the brief says about the system: what it does in one go, what it cannot take back, who else acts at the same time.

## Do

1. Write one flow for each goal, named after the goal. List every way in, such as a menu, a link in a mail or coming back later. Each is
   a `start`. List how it can end: done, or left on purpose.
2. Write the usual way first: one `action` for each thing that the person does or learns. Name what they see in the words of the screen.
3. Add each `decision` that the person or the system really makes. Its text is the question. Each answer is a step of its own whose text
   begins with the answer. Do not ask the person what the system already knows.
4. Add the other ways: changing one's mind before it counts, doing only a part, having done it already, somebody else being faster. When
   the person can do nothing about it, that is an `action` with an end of its own, not a failure.
5. Go through the steps that ask the server or wait. Each way in which one can fail is a step of the kind `failure`, not a remark on
   another step. Its text says what counts now and what was kept. Refused, nothing sent, no answer, and only a part done are different
   failures, because the person has to do something different in each.
6. Lead each failure back into the usual way. After "no answer", first look at what counts, then send again. When looking fails too, it
   is still unknown: say so, and lead back to looking.
7. Compare with the states of the screens. A failure that no state shows, or a state that says something else, is a gap: name it in your
   answer, with the text that you propose. Change no `SCR` node.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 4 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#4-structure). A finished one:
[example](references/example.md).

- `flows.json`: one `FLOW` node for each goal. Its `deps` name the `US` or `REQ` that it serves, never a screen. Each step has `id`,
  `kind`, `text` and `next`, and `screen` where it happens on one. Give the steps short names that say something, such as `refused`.

The node holds nothing but the way. Checks for a test become `AC` nodes in `ux-handoff`. Questions and gaps go into your answer.

Main session: `ux lint <feature>`, then `ux render <feature>`. Open `flows.md` and follow each arrow once. Then `ux status <feature>`.
Name the screens that have to be looked at again when the flow changes: the main session adds the flow to their `deps`, and nothing else.

## Done when

- `ux lint` has no error but the missing states and wireframes, and no note about the flow.
- Each requirement in scope that a person acts on is served by a flow.
- Each step that asks the server has its failures, and each failure says what counts now.
- Each failure is shown by a state of its screen, or is in your list of gaps.

## Stop when

- Nobody knows what the system does in a case that changes the way, such as whether it can take something back. Ask, and say what you
  would assume.
- The goal needs a screen that does not exist. Propose it for `ux-blueprint`.
