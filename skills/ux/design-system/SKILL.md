---
name: design-system
description: "Use to collect the tokens and components that a project has, find what is there twice, turn a chosen look into a system, or add a part to it. One page shows all of it."
---

# Design system

Write down the values and components that new screens are built from, and show them on one page. What exists wins.

## Needs

- **The code, or a chosen look.** An app that exists is the source. For a new product it is its brand, or `personality.md` with a choice.
  With an open "Choice", stop and name `visual-design`.
- `tokens.json`, `components.json` and `system.html` in `docs/ux-superpowers/project/`: if they are there, add only what is missing. An
  approved value stays.
- Optional: `SCR` nodes, for the states of components.

If sources contradict each other, the order is: what a person approved, the token files or theme of the code, what most components use,
`personality.md`. Report it.

## Do

### 1. Collect

1. `ux tokens` lists variables, `@theme` and token files with their lines. An agent without a shell gets it from the main session,
   or reads the files.
2. Then search the components and styles for what they write themselves: colors, type, distances, corners, shadows, durations. Look in inline
   styles, class names such as `bg-[#…]`, theme objects and pictures too.
3. Count where each value stands, and for what. The same value for two jobs is two jobs.
4. List the components with their variants, states and callers. Look for the same thing under another name, and for copied markup.

### 2. Group, and decide nothing

Sort the values by job. In each group, mark what is close together or does the same job.

**A duplicate is a question, not a decision.** You do not see whether somebody wanted both.

- Every value in use gets its node, also the odd ones, with its name and value. Do not round, rename or leave out.
- No node says that another one replaces it or is old, until a person said so. "Assumed: use this one" is a decision too.
- For each group write one question: the values, how often and where, what would change, and what you recommend.
- What nobody uses and what is broken is a finding. Report it, do not repair it. Without an answer, nothing changes.

### 3. Say what stands on what

Each color for text, icons, edges of fields and focus gets `pairs` with every ground on which it really stands. Look in the code, also at
hover, errors and the dark theme. Write down a pair that fails too: `ux lint` shows it, and a person decides. Disabled controls need no limit:
name them in the title, and give them no pair.

### 4. In a new product, make few

Take the values from the chosen direction or the brand. Name them by their job, such as `var(--color-edge)`. Every token is used. Six text sizes, one row
of distances and two or three corners are usually enough. Each component has the states that the `SCR` nodes ask for, and focus.

### 5. Show it on one page

Later parts are built from `system.html`. Read [the page](references/system-page.md). In a new product make it now, before any screen is
designed in full.

**A later part adds only what is missing.** Try the parts there first, then a new variant, also if that reopens other screens. A new one says why none does.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 2 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#2-describe-what-all-features-share). A finished one:
[example](references/example.md).

- `tokens.json`: one `TOK` node for each value, with `name` if the code has one, `$type`, `$value`, `pairs`, and `places` with file
  and line. A theme has nodes of its own. Titles say "text size" or "radius": `ux lint` needs that word.
- `components.json`: one `CMP` node for each component, with its tokens in `deps`, `variants`, `states`, and its file in `exists`.
- `system.html`: the entries of the components. `ux render project` writes the tokens.
- What belongs together and is not decided: `notes` in each of these nodes, starting with "Open:", with the IDs of the others.
- Change no code, style or token file of the project. Once a person decided, that is a task of its own.

Then the main session runs `ux render project` and `ux lint project`, looks at the page, asks the questions, and requests the approval:
`ux request project foundation`.

## Done when

- Every value of the code is in a node, or in the report with the reason why not.
- What is there twice, values and components, is a question with places and a recommendation.
- No node replaces another without the name of the person who decided it, and when.
- Every text color has its pairs, and each error of `ux lint project` is in the report with its place.
- Somebody looked at the page. In a new product it shows each component in each variant and state. For collected code: the tokens and the
  components that the next part uses.

## Stop when

- The project uses a design system from a package. Write down its name, its version and what the project changes in it, not all its values.
- A person has to choose which of two values stays, and the task cannot go on without it.
