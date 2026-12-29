---
name: wireframe-design
description: "Use when the states and behavior of the screens are written and it has to be drawn in grey what stands where in a narrow and in a wide window. In a new product, after the look is chosen."
---

# Wireframe design

Draw what stands where, in grey, while a change is still cheap.

## Needs

- **`SCR` nodes with `states` and `behavior`:** required. Without the nodes, stop and name the skill `ux-blueprint`. Without one of the fields:
  `interaction-design`.
- **Where `visual-design` has to choose a look** (a new product without a brand, a redesign that gets a new look), it writes the
  arrangement of the screen that it drew into `behavior.responsive`. Without that, stop and name that skill. For screens and
  windows that no direction shows, derive it from the chosen one, write it there, and name them to the person. How much
  picture is decided for each screen by [the same test](../visual-design/references/directions.md#how-much-picture).
- **`FLOW` and `NAV` nodes:** optional, for the entries and next steps that have to be there.
- In an existing app, its screens: the new part has to fit in.

## Do

1. Look for open questions first, in `blueprint.md` and in the nodes. A question is about the structure when its answer adds,
   removes or moves a part of a screen. A question with a noted assumption is settled. **A screen with an open question about its
   structure gets no wireframe:** no guess, no box that hides it. Draw the other screens, and return the question with both sides
   and what each would mean for the screen.
2. Fix the order of reading for each screen: what the person came for is first, then what they do about it. It is the order of the HTML in
   every window.
3. Draw one page for each screen, with one view for each picture that a person judges:
   - the default;
   - the hardest state: the person came for something and cannot have it. Show what they can do instead;
   - each state in which parts appear, go away or cover others. If only that part changes, draw only it, in a `.window.part`.

   Name the state in the heading of the view.
4. Draw each view narrow and wide. The arrangement comes from `behavior.responsive` and, after a choice, the pictures in
   `directions/`. If it does not work, say so and propose the change: do not draw something else. Add the medium window where it
   is neither of the two.
   - Whoever reads the wide window column by column, from the left, meets the same order as in the narrow one.
   - Both windows have the same actions. What waits behind a press in the narrow one is named there.
5. Use real words and data that fit together, the longest that can occur, and enough rows to fill the first screen. Every action that a
   state mentions is in a view, as a real `<button>`, `<a>` or field with its label.
6. **On a phone, what the person works on begins in the first view:** settings and tools that would fill it are reduced, or come
   on request. If a third of a wide window's first screen is empty, look for something that people compare, or that waits behind a
   press or a scroll. If there is nothing, or the column is narrow on purpose (`.measure`), a note says why.
7. Number at most five decisions for each view and say below why, not what.

**For a small change of an existing screen,** one page with the changed part is enough, as a `.window.part` in both widths. The neighbors
that stay are boxes with the class `same` and their names.

The page uses only the grey stylesheet of the plugin: no color, font, image, `style` or script of its own.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 4 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#4-structure). Read
[the frame of a page and its classes](references/classes.md) before you write HTML. A finished page: [example](references/example.md).

In the folder of the feature:

- `wireframes/wireframe.css`: an unchanged copy of `${CLAUDE_PLUGIN_ROOT}/providers/manual/wireframe.css`. An agent
  without a shell leaves it to the main session. If there is one already, keep it: signed wireframes rest on it.
- `wireframes/<screen>.html`: one page for each screen, with the ID of the screen in its heading.
- `wireframes.json`: one `WIRE` node for each page. Its `deps` name the `SCR`, its `files` the page and the stylesheet.
- `screens.json`: only an arrangement that you derived, in `behavior.responsive`.

Main session: `ux lint <feature>`. Open every window of each page in a browser: is something cut off, covered or lost in empty
room? Then `ux status <feature>`. If it asks for `ux request <feature> structure`, show the person the pages or pictures of them.
Name the two or three views to judge first.

## Done when

- Each screen in scope has a page, or a question about its structure in your answer.
- All parts come in the same order in all windows of a view, also the columns of a table.
- Every action in `states` is in a view.
- The wide window shows on its first screen what `behavior.responsive.wide` promises.
- `ux lint` has no error, and no note about unknown classes.

## Stop when

- A drawing shows that two states or two roles need different screens. Propose that for `ux-blueprint`.
