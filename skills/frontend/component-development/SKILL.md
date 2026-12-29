---
name: component-development
description: "Use when one UI component has to be built, changed, extended or tested, such as a new variant, a missing state or a shared part."
---

# Component development

Find the component that exists, or build it. Make it work in every state, and prove that with tests.
A whole screen is the work of `design-to-code`.

## Needs

- **`project/frontend-architecture.md`:** required for a new product, a feature and a redesign. Without it, stop and name the skill
  `frontend-architecture`. A bug fix, a refactor or an emergency goes by it if it is there, and otherwise by the existing code.
- **A passed `handoff`:** with the module `ux` on, a new product, a feature and a redesign start only when `ux status <feature>` shows
  `handoff` as `passed` or `waived`. Otherwise stop and give its `Next:` line. Bug fixes, refactors and emergencies do not wait.
- `PCMP`, `CMP`, `TOK` and `COPY` nodes: optional. Without them, go by the person and the parts beside it.
- **The profile** that `ux stack` names: its topics components, tokens, testing and accessibility. Without one, go by the code.

## Do

1. **Search by role, look and words,** not only by name: in the shared and the topic folders, the styles and the installed packages.
   Open what you find and see who uses it. Then decide:

   | Found | Do |
   |---|---|
   | The same role with another look or weight | A new value of its variant property. Never a copy or a wrapper with another style |
   | The same part without a state, a size or an event | Extend it. Those who use it today see no change |
   | A smaller part of it | Build the new one from that part |
   | The same look with another role, such as a link like a button | Share the styles, not the component |
   | Nothing | A new one, where the architecture puts it |

2. **Settle the contract before the code:** properties, variants, states. Two switches that exclude each other are one property with
   names. Content that differs from place to place comes in as children.
3. **Go through every state for every variant.** Start with those of the `CMP` and the `SCR`. What people operate also has: normal,
   under the pointer, focused by keyboard, pressed, off, busy. Content has: none, many, very long.
   Rules of a variant can undo those that all share. Does it still react to the pointer while it is off or busy? Can its focus
   be seen on its own ground? Measure the contrast in each state.
4. **Write tests that fail without your change,** and see them fail:
   - What a person perceives: role, name, focus, what a press does. The name of a class proves no look.
   - Each state that changes behavior, for every variant in one table. The next variant only adds its name.
   - **The keyboard in a test of its own:** Tab reaches it, its keys do what the pointer does (Enter and Space, arrows in a group,
     Escape for what opens), while busy the focus stays and the keys do nothing.
5. **Style with the names of tokens,** type and corners too. Without a name: see "Stop when".
6. **Look at it** in a browser, every variant in every state. Unit tests see no style. Without a browser, say what nobody has seen.

Report older faults. Correct them only in your variant, or when asked.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- The component, its styles and its tests.
- **The `PCMP` node,** a new one if none fits, when code and tests are done: the changed files in `files`, and the `contract` with
  `props`, `variants`, `states`, `reuses` and `searched`, for the whole component. See
  [file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#6-handoff).
  This reopens `handoff`, so it comes last: with the policy `block`, UI files cannot be edited until it is signed again.
- If the shared component has a `PCMP` in `project/components.json`, change that contract too. A person signs it again.
- In a bug fix, a refactor or an emergency, add no node and no contract. Correct one that is no longer true.

Run `ux lint <feature>` and correct the errors of `components`. Answer its notes and those of `same-job` in your report.

Main session: compare the node with the design, then `ux approve <feature> handoff --by ux-lead`, or `ux request <feature> handoff` if
a person signs it. Then record `engineering-tests`.

## Done when

- No second component has the same role, or your report says why.
- Every state of the contract exists in the code, and each that changes behavior has a test, for every variant.
- One test uses only the keyboard, if people operate the component.
- Each new test failed before the change, or your report says why it could not.
- All tests, type check and build pass, and `ux lint` shows no error.

## Stop when

- The tokens lack a color, a size or a corner, or the design a state. Say where and what is nearest. A person decides.
- The change would alter how an existing variant looks or behaves for others.
- Two existing components do the same, and it is not clear which one stays.
- A package is missing. Say "not run, blocked" with the command.
