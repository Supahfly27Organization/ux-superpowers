---
name: prototype-design
description: "Use when the screens and their states are approved and it has to be decided how they look and behave, as an HTML prototype that a person can open."
---

# Prototype design

Make the screens real enough to judge: one local HTML file for each screen, with real content and every state.

## Needs

- **`SCR` nodes:** required. Without them, stop and name the skill `ux-blueprint`. Reviews and the signature need a passed
  `structure`.
- **`personality.md`, tokens (`TOK`) and components (`CMP`) of the project:** optional, but if they are there, they decide the look.
  Without a personality, take the look from the Character part of the brief, and say so.
- `WIRE` and `COPY` nodes: optional. Without them, use the wireframes and words of `blueprint.md`.
- **A browser tool that the project already has,** such as Playwright, for screenshots. Without one, write "screenshots: not run,
  blocked" and the command that would install it, for a person to approve. The critique cannot pass without images.

## Do

### Decide the look in writing

Before any HTML, write the field `direction` of the `PROTO` node. The person signs it with the screens:

- **World:** what the people of the brief see and touch around this task. Signs, tools, paper, sounds, words.
- **One idea** that only this product could have, taken from that world. It shows the answer to the main question of the screen. It
  is the one bold thing; all else stays quiet. In a list it stays small, so that people still see several items at once.
- **Typeface, color, layout:** for each the choice, the reason in this brief, and what you turned down. Use a typeface that the
  project has or that ships with the systems of the brief, with the fallback for each. Link to no font service. If a better one
  would have to be downloaded, propose it with its license.
- **Loud and quiet:** where the character shows, such as success and empty, and where it steps back, such as errors.

Then test it: put another product's name on the page. If the reasons still hold, choose again. The first idea is usually everybody's:
a grid of equal white cards with round corners and soft shadows, a blue or violet button, Inter, small gray capitals above each
heading, cream paper with a serif, black with one neon color.

### Build it

1. Start with the hardest state on the narrowest width: the person cannot have what they came for, and the content is at its
   longest. Settle the layout there. Then make the other states.
2. Write one HTML file for each screen that opens without a server or a build. Each state of the `SCR` node has its own address, such
   as `book.html#offline`. The actions work: a press leads through `loading` to what comes next.
3. A small bar switches the states and says that the data is made up. It is a tool of the prototype: `?bare` hides it.
4. Use real content: names and times that fit together, long ones too.
5. Put every color, size and distance that is used twice into a CSS variable, with the same name as its `TOK` node.
6. Give it what a picture does not show: semantic elements, visible focus, calculated contrast, targets of 44 pixels, changes that a
   screen reader announces, less motion for those who ask for it.

### Look at it

1. Take a screenshot of every state at the first width of the brief, and of the default and the hardest state at a narrow, a medium
   and a wide one, with `?bare`. Save them in `screenshots/` of the feature.
2. Open every picture. Is the answer the first thing you see? How many of the things that people compare fit on the first screen of a
   phone? Is anything cut off or lost in empty space? Does the wide one use its width? Is the one idea there, or only described in
   `direction`? Would somebody who has not read `direction` understand it? Fix and take them again.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 5 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#5-design). A finished one:
[example](references/example.md).

- `prototype/*.html` and `screenshots/` in the folder of the feature.
- `design.json`: one `PROTO` node for each screen with its `direction` and every file it uses, and one `CMP` node for each component
  with its variants and states. As long as the project has no tokens, add them there as `TOK` nodes.

Main session: `ux lint <feature>`. Then let two other agents review it, as step 5 describes: `ux-critique` with all screenshots, and
`accessibility-design`. Record both, fix what they found, and ask: `ux request <feature> design`.

## Done when

- Every state of every `SCR` node opens by its address, and has a screenshot that you looked at.
- `direction` gives a reason from this brief for typeface, color and layout, and the pictures show the one idea.
- Every variable in the CSS is a `TOK` node, and every part that appears twice is a `CMP` node.
- `ux lint` has no error.

## Stop when

- A state cannot be drawn without a new requirement or screen. That goes back to `ux-blueprint`.
- The approved tokens or components do not fit. Propose the change, do not work around them.
