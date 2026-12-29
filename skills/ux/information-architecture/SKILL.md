---
name: information-architecture
description: "Use when the screens are known and it is open how people get to them: menus, what each role sees, names of the entries, and whether a search is needed."
---

# Information architecture

Decide where each screen is found, by whom, and under which name, before anybody draws a menu.

## Needs

- **`blueprint.md` and `SCR` nodes:** required. Without them, stop and name the skill `ux-blueprint`. Each screen needs `roles`.
- The navigation that the app already has: extend it. A new structure for it is work of its own that the person has to want.
  The main menu is the `NAV` node of the feature that made it: add a missing entry there, with an address as `target`, never a second
  menu. A person then signs `structure` of that feature again.

## Do

1. List the screens with their roles and how often each role needs them. Take the frequency from the brief or the blueprint. What you
   have to guess is an assumption: say so.
2. Make areas from what people do, not from tables in the database or departments:
   - the **main area** on every screen, with what a role needs most;
   - areas on single screens, such as the way from a list to one of its things;
   - what is needed rarely, together under a heading or behind the person's name.
3. Put each screen as high as its use asks for. What a role needs daily is one press away on every screen, in a narrow window as well.
   A screen about one thing is reached from the list or the message where the person meets that thing, not from the menu. Add no page
   that only holds links.
4. Keep one place and one name for everybody who has the entry. An entry that a role may not use is not shown to it. What it sees when
   it opens the address anyway is the state `permission-denied` of the screen.
5. Name each entry in the words of the people who use it, so that they can tell what is behind it and what is not. Change the names when
   two entries could hold the same thing.
6. Decide about search, with the reason. People search when they know what they want, by a name or a number, and it is not in sight: how
   many things are there, and how many fit on a screen? If a list with a filter or the usual way is enough, there is no search. If there
   is one, say on which screens it stands, what it finds for each role, and what follows when it finds nothing.
7. Walk every way. For each role, go from its first screen to each screen that has the role, using only entries that you wrote. Write
   down the path. Where there is none, an entry is missing. A link in a mail is a second way, never the only one.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 4 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#4-structure). A finished one:
[example](references/example.md).

- `navigation.json`: one `NAV` node for each area. Its `deps` are the screens in `items` and `on`.
  - `items`, each with `label`, `target`, all its `roles`, and `group` if the area has headings.
  - `on` for an area that stands only on some screens.
  - `place`: where it stands in a narrow and in a wide window.
  - `search` in the main area: the decision and its reason. It is part of what the person signs.

Nothing else is a `NAV` node: rules for a role or paths have no `items`. The table of paths goes into your answer.

Change no `SCR` node. A filter, a counter or a button that no screen mentions is a proposal in your answer.

Main session: `ux lint <feature>`, then `ux status <feature>`.

## Done when

- Your table has a path for each screen and each of its roles, and each step of it is an entry with that role.
- No entry has a role that its target does not have.
- What is needed daily is one press away in a narrow window too, and every longer path has a reason.
- `search` says yes or no, and why, with the numbers of this product.
- `ux lint` has no error but the missing states and wireframes.

## Stop when

- A screen has no `roles`, or two documents give it different ones. Ask who may see it.
- A task needs a screen that does not exist. Propose it for `ux-blueprint`, do not write it.
