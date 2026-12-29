---
name: ux-brief
description: "Use when a product or feature has no agreed goal, audience, scope or requirements yet, or when a PRD or stories have to be taken over."
---

# UX brief

Agree on what the design has to achieve, before anybody thinks about screens.

## Needs

No input is required. Use what there is:

- **A PRD, stories or another document** in the project or the request: the source. The brief links to it and holds only what it lacks.
  Read [how to take it over](references/import.md) before you write. "Approved" in it is never an approval of ours.
- **`research.md`**: optional. Without it, everything you say about people is an assumption, and so is every finding in it with the
  class `[assumed]` or `[simulated]`. If the project has messages, interviews or figures about users that nobody has summed up, use
  the skill `ux-research` first.
- **The person:** ask at most three questions, only those whose answer changes the audience or the scope, each with the answer that
  you would assume. If nobody can answer, go on with your answers and list them as assumptions. A contradiction between two sources
  is different: it waits for an answer.

## Do

1. Compare the goals, measures and rules of all sources in pairs: can both be kept for one person in one situation? If not, put the
   contradiction at the top of the brief as in [how to take it over](references/import.md#look-for-contradictions-first).
2. Write `brief.md` on one page, with these parts. Screens and states come later, with `ux-blueprint`:

   | Part | Holds |
   |---|---|
   | Problem | What goes wrong today, for whom, in which situation. No solution |
   | Goal | One sentence that later decisions can be measured against |
   | People and situation | Each role, where they are, what they hold, how much time and attention they have |
   | Platforms | Devices, input and languages, the most important one first |
   | Success | Two to four measures: what is counted, how, the target and by when |
   | Scope | What the first version does, and what waits, with the reason |
   | Character | How it should feel and what it must never feel like, brand rules, products that the person likes or dislikes |
   | Risks | What could make this fail although the screens work, and the first sign of it |
   | Assumptions | A table: assumption, what changes if it is wrong, who can confirm it |

3. Mark each figure that nobody measured or decided as "proposed", and say how to count what nobody has counted yet.
4. Keep the Character part concrete, because the look is taken from it: "answers before you have put your bag down", not "modern and
   friendly".
5. Write the requirements: one `REQ` for each ability, as something that can be seen to be true or false, without words about the
   interface. Give each a `priority` (`must` or `should`). What waits gets `"outOfScope": true`. Add a `US` where the role or the
   reason matters.

**A new product stops after step 4.** A person signs the brief first. Write the requirements after that.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: steps 3 and 4 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#3-create-the-feature). A finished one:
[example](references/example.md).

- `brief.md`, listed in `feature.json`. A PRD or stories file is listed there too, as `requirements`.
- `requirements.json` with the `REQ` and `US` nodes. A `REQ` from a listed document has it in its `deps`.

Main session: `ux feature <feature> --title <title> --type <type>` if the feature does not exist, and `ux lint <feature>` at the end.
Then ask for the signature: `ux request <feature> brief` for a new product. Otherwise the brief is signed with the structure, after
the skill `ux-blueprint`.

## Done when

- Every measure of success has a method and a target, and every figure has a source or the word "proposed".
- Everything that no source says is in the table of assumptions.
- Every requirement can be answered with yes or no, and serves the goal.
- Nothing in the brief repeats the PRD, and nothing calls a requirement agreed because the PRD is approved.

## Stop when

- The brief of a new product is ready: it waits for a signature.
- Two goals, rules or sources contradict each other. Ask which one holds. Until then write no `REQ` that depends on the answer, request
  no signature and do not go on to the screens.
- The problem can be solved without a change of the interface. Say so.
