---
name: design-system
description: "Use to collect the tokens and components that a project has, find what is there twice, or turn a chosen look into tokens with checked contrast."
---

# Design system

Write down the values and components that new screens are built from. What exists wins, and only a person decides that something goes.

## Needs

- **The code, or a chosen look.** An app that exists is the source. For a new product it is `personality.md` with a choice. If its "Choice"
  is open, stop and name the skill `visual-design`.
- `tokens.json` and `components.json` in `docs/ux-superpowers/project/`: if they are there, add to them. An approved value stays.
- `SCR` nodes: optional. They show which states a component needs.

If sources contradict each other, the order is: what a person approved, the token files or theme of the code, the values that most
components use, `personality.md`. Report each contradiction.

## Do

### 1. Collect

1. `ux tokens` lists variables, `@theme` and token files with their lines. An agent without a shell gets this list from the main session,
   or reads the files.
2. Then search the components and styles for what they write themselves: colors, typefaces, text sizes, distances, corners, shadows,
   durations. Look in inline styles, class names such as `bg-[#…]`, theme objects and pictures too.
3. Count where each value stands, and note what it is there for. The same value for two jobs is two jobs.
4. List the components with their variants, states and callers. Look for the same thing under another name, and for markup that is copied
   instead of shared.

### 2. Group, and decide nothing

Sort the values by job: ground, text, edge, action, state, then type, distance, shape, motion. In each group, mark what is close together
or does the same job.

**A duplicate is a question, not a decision.** You see two values. You do not see whether somebody wanted both.

- Every value that is in use gets its node, also the odd ones, with the name and the value that it has. Do not round, rename or leave out.
- No node says that another one replaces it, is old, or is to be avoided, until a person said so. "Assumed: use this one" is a decision too.
- For each group write one question: the values, how often and where, what would change on the screen, and what you recommend.
- What nobody uses, and what is broken, such as a contrast that is too low or a dark theme with holes, is a finding. Report it, do not
  repair it.

If nobody can answer, the questions stay open, and everything stays as it is.

### 3. Say what stands on what

Each color for text, icons, edges of fields and focus gets `pairs` with every ground on which it really stands. Look in the code, also at
hover, disabled, errors and the dark theme. A pair that fails is written down all the same: `ux lint` shows it, and a person decides what
changes. Never leave out a pair to get rid of an error. Disabled controls need no limit: name them in the title, and give them no pair.

### 4. In a new product, make few

Take the values from the chosen direction. Name them by their job, such as `var(--color-edge)`, not by how they look. Every token is used
by a component or a screen. Six text sizes, one row of distances and two or three corners are usually enough. For each component write the
states that the `SCR` nodes ask for, and focus.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 2 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#2-describe-what-all-features-share). A finished one:
[example](references/example.md).

- `tokens.json`: one `TOK` node for each value, with `name` if the code has one, `$type`, `$value`, `pairs`, and `places` with file
  and line. A theme has nodes of its own. Titles say "text size" or "radius": `ux lint` needs that word.
- `components.json`: one `CMP` node for each component, with its tokens in `deps`, `variants`, `states`, and `exists` with its file.
- What belongs together and is not decided: `notes` in each of these nodes, starting with "Open:", with the IDs of the others. Changing `notes`
  needs no approval.
- Change no code, no style and no token file of the project. Once a person decided, the change of the code is a task of its own, and the
  node says who decided and when.

Then the main session runs `ux lint project`, asks the questions, and requests the approval: `ux request project foundation`.

## Done when

- Every value of the code is in a node, or in the report with the reason why not.
- Each group of values that are alike, and each pair of components that do the same, is a question with places and a recommendation.
- No node replaces another without the name of the person who decided it.
- Every text color has its pairs, and each error of `ux lint project` is in the report with its place on the screen.

## Stop when

- The project uses a design system from a package. Write down its name, its version and what the project changes in it, not all its values.
- A person has to choose which of two values stays, and the task cannot go on without it.
