---
name: prototype-design
description: "Use when the screens and their states are approved and it has to be decided how they look and behave, as an HTML prototype that a person can open."
---

# Prototype design

Make one HTML file for each screen, with real content and every state.

## Needs

- **`SCR` nodes:** required. Without them, stop and name the skill `ux-blueprint`. Reviews and the signature need a passed
  `structure`.
- **The look,** optional: `personality.md` from the skill `visual-design`, and from `design-system` tokens (`TOK`), components (`CMP`) and
  the page with both, `project/system.html`. They decide.
- Optional: the existing interface, `WIRE` and `COPY` nodes.
- **A browser for screenshots.** Without one: "screenshots: not run, blocked" and the command
  that would install it, to approve.

## Do

### Ask who draws

Main session, once for each feature: Claude Design (first, if [its page](../../../providers/claude-design/README.md) says it is there), another tool, or you, as
HTML? An open request in `design-requests/` is the answer. If nobody answers, you draw. For the other two, read
[a design from outside](references/outside.md).

### Look at what is there

1. **`system.html`:** take the style and markup of its entries as they are, and change only the content. Your CSS places a part and changes nothing
   inside it. What has to differ, or is missing and useful for a second screen, goes there first, with `design-system`.
2. **The two screens closest to yours,** approved ones first, else those of the running app. Without a page, read
   the variables, components and page frame in the code. The same thing looks, reads and behaves the same.

### Decide the look in writing

Before any HTML, write the field `direction` of the `PROTO` node. Several screens share one: the first node holds it, the
others name it. Read:

- [an existing look](references/existing-look.md): what is inherited and what is new
- [a new look](references/new-look.md): in a new product, or a redesign that wants one

### Settle the layout

1. Take the hardest state: the person cannot have what they came for, and the content is at its longest. Draw it narrow and wide and look,
   before any other state.
2. Read [wide windows](references/wide-windows.md).
3. A wide window that stays mostly empty needs a reason in `direction.wide`, from the content or the task. "Calm" is none.

### Build it

1. Each file opens without a server or a build. Each state of the `SCR` node has its own address, such as
   `book.html#offline`. The actions work: a press leads through `loading` to what comes next.
2. A small bar switches the states and says that the data is made up. `?bare` hides it.
3. Use real content: names and times that fit together, and the longest that can occur, also one long word.
4. A part that you add later goes through every state again. Do the main action several times in a row: its messages may not push the content
   away. Where one action is forbidden, try the others: does one of them do harm?
5. Every color is a variable from a token, and so is each size and distance used twice.
6. Give it what a picture does not show: semantic elements, visible focus, calculated contrast, targets of 44 pixels, changes that a
   screen reader announces, less motion on request.

### Look at it

1. Take a screenshot of every state, narrow and wide, and of the default and the hardest one at 768, with `?bare`.
2. Open every picture. Is what people ask most answered in the first view? Is anything cut off? How much of what people compare fits
   on a phone's first screen? What does only the wide window show? Next to the existing screens or the chosen direction: the same
   look, no frame around what stood free? Fix, retake.

An agent without a shell leaves pictures and `ux` commands to the main session.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 5 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#5-design). A finished one:
[example](references/example.md).

- `prototype/*.html` and `screenshots/`, in the folder of the feature.
- `design.json`: one `PROTO` node for each screen with its `direction` and every file it uses, and one `CMP` node for each component
  that only this feature has, with its variants and states. As long as the project has no tokens or components, add those you use as `TOK`
  and `CMP` nodes, with the names and values of the code and the file in `exists`.

Main session: `ux lint <feature>`. Then two other agents review it (step 5): `ux-critique` with all screenshots, and
`accessibility-review`. Record both. Fix each finding that means `fail`, then review again:
[when to stop](../../orchestration/using-ux-superpowers/references/review-rounds.md). After both pass: `ux request <feature> design`.

## Done when

- Every state of every `SCR` node opens by its address, and has a narrow and a wide screenshot that you looked at.
- `direction` says what is inherited and what is new, or gives a reason from this brief for each choice, and the pictures show it.
- Every variable in the CSS is a `TOK` node or one of the project. Every part that appears twice is a `CMP` node, and looks as on
  `system.html`.
- `ux lint` has no error.

## Stop when

- A state cannot be drawn without a new requirement or screen. That goes back to `ux-blueprint`.
- The existing look does not fit the task. Propose the change to the person.
