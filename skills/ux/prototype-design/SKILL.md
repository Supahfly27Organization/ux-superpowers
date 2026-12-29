---
name: prototype-design
description: "Use when the screens and their states are approved and it has to be decided how they look and behave, as an HTML prototype that a person can open."
---

# Prototype design

Make the screens real enough to judge: one local HTML file for each screen, with real content and every state.

## Needs

- **`SCR` nodes:** required. Without them, stop and name the skill `ux-blueprint`. Reviews and the signature need a passed
  `structure`.
- **The existing interface,** if there is one: its CSS, components and screens.
- **`personality.md`, tokens (`TOK`) and components (`CMP`) of the project:** optional. If they are there, they decide the look.
- `WIRE` and `COPY` nodes: optional. Without them, use the wireframes and words of `blueprint.md`.
- **A browser for screenshots:** a tool of the project, such as Playwright, or a browser installed on this computer. Say which. Without
  one, write "screenshots: not run, blocked" and the command that would install it, for a person to approve. The critique cannot pass
  without images.

## Do

### Look at what is there

Always first, also when no node records a look. Read the variables, the shared components and the page frame in the code. Take
pictures of the two screens closest to yours. They stay beside yours until the end.

### Decide the look in writing

Before any HTML, write the field `direction` of the `PROTO` node. The person signs it with the screens. Several screens of a feature
share one: the first node holds it, the others name that node.

- **In an existing interface** it says what is inherited and what is new: read [an existing look](references/existing-look.md).
- **In a new product,** or a redesign in which the person wants a new look: read [a new look](references/new-look.md).

Read the one that applies before you draw.

### Build it

1. Start with the hardest state on the narrowest width: the person cannot have what they came for, and the content is at its
   longest. Settle the layout there. Then make the other states.
2. Write one HTML file for each screen that opens without a server or a build. Each state of the `SCR` node has its own address, such
   as `book.html#offline`. The actions work: a press leads through `loading` to what comes next.
3. A small bar switches the states and says that the data is made up. `?bare` hides it.
4. Use real content: names and times that fit together, and the longest that can occur, also one long word.
5. A part that you add later, as after a review, goes through every state again: what does it do while something else runs?
6. Put every color, size and distance that is used twice into a CSS variable. One that the code has keeps its name and value.
7. Give it what a picture does not show: semantic elements, visible focus, calculated contrast, targets of 44 pixels, changes that a
   screen reader announces, less motion for those who ask for it.

### Look at it

1. Take a screenshot of every state at the first width of the brief, and of the default and the hardest state at a narrow, a medium
   and a wide one, with `?bare`. Save them in `screenshots/` of the feature.
2. Open every picture. Is the answer the first thing you see? How many of the things that people compare fit on the first screen of a
   phone? Is anything cut off or lost in empty space? Does the wide one use its width? Do groups with a fixed order run in one
   row or one column? Next to the pictures of the existing screens: the same app? Fix and take them again.

An agent without a shell leaves pictures and `ux` commands to the main session.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 5 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#5-design). A finished one:
[example](references/example.md).

- `prototype/*.html` and `screenshots/` in the folder of the feature.
- `design.json`: one `PROTO` node for each screen with its `direction` and every file it uses, and one `CMP` node for each component
  with its variants and states. One that exists in the code has its file in the field `exists`. As long as the project has no
  tokens, add those you use as `TOK` nodes, with the names and values of the code.

Main session: `ux lint <feature>`. Then let two other agents review it, as step 5 describes: `ux-critique` with all screenshots, and
`accessibility-design`. Record both. Fix each finding that means `fail`, then review again.
[Review rounds](../../orchestration/using-ux-superpowers/references/review-rounds.md) says what a later review looks at and when to
stop. After both pass, ask: `ux request <feature> design`.

## Done when

- Every state of every `SCR` node opens by its address, and has a screenshot that you looked at.
- `direction` says what is inherited and what is new, or gives a reason from this brief for each choice, and the pictures show it.
- Every variable in the CSS is a `TOK` node or one of the project, and every part that appears twice is a `CMP` node.
- `ux lint` has no error.

## Stop when

- A state cannot be drawn without a new requirement or screen. That goes back to `ux-blueprint`.
- The existing look does not fit the task. Propose the change to the person, do not work around it.
