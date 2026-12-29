---
name: ux-critique
description: "Use when wireframes, a prototype or built screens need an independent critique: do they solve the problem, are they clear, do they look right?"
---

# UX critique

Find what keeps the people in the brief from their goal, and say it so that somebody else can correct it without asking.

## Needs

- **`SCR` nodes:** required, with their states. Without them, stop and name the skill `ux-blueprint`. In an audit, go on
  without them or their states: judge what the running app shows.
- **Something to look at,** one of: `PROTO` nodes, `WIRE` nodes, or the running app. Without any, stop and name `wireframe-design` or
  `prototype-design`.
- **Pictures** of each state at a narrow (360 to 390 pixels), a medium (768) and a wide width (1280 or more), without tool bars or
  switches that only the prototype has. The reviewer cannot open a browser. Without pictures of a prototype or an app the verdict is
  `not-verified`.
- `brief.md`, `CMP`, `TOK`, `COPY`, `personality.md` and `project/system.html`: optional. Say what was missing.

## Do

### Main session: start the review

1. Take the pictures. Name each file by its state and width, such as `error-390.png`. Add some of `system.html` and of up to
   three approved screens: [the same things](references/same-things.md) says which.
2. Start a new agent `ux-superpowers:ux-reviewer` with the name of the feature, the check `ux-critique`, the folder of the pictures and
   what they show: wireframe, prototype or app. In a later round, add what
   [review rounds](../../orchestration/using-ux-superpowers/references/review-rounds.md) asks for. Say nothing about how good it is, and
   name no doubt of your own.

### Reviewer: critique

The agent file has the order, the grades and what means `fail`. To find something:

1. **Know what you have.** A wireframe is judged by order, content, words and ways, not by color or typeface. A design that came back
   from outside as a picture shows words, order and look. It proves nothing about tokens, semantics or interaction: write these under
   what you could not check, with the name of the artboard.
2. **Walk the task,** state by state, as the people in the brief with what they know. What do they have to know or
   decide here, and does it stand there? After a failure: what holds now, and what can they do? After success: what do they need when
   they put the device away?
3. **Compare the content with itself.** Calculate sums, counts and dates again. Check each statement against the rules in the brief.
   Does one thing have the same name in every state? Does a word belong to the business and not to these people?
4. **Compare the weights.** Cover the words: what looks like the next step, and is it? Do two actions with different consequences look
   alike? Does anything differ by its color alone?
5. **Compare with the nodes.** Each state that a `SCR` node describes, and each sentence in it: is it on the picture?
6. **Compare with the other screens,** as [the same things](references/same-things.md) says.

Then test each suspicion before it becomes a finding:

- **Where?** Name the element by its words or its place, with the state and the width. "The layout" is no place.
- **Who, and what happens to them?** Name somebody from the brief and what goes wrong for them. If you cannot, it is your taste: leave
  it out. For a difference from other screens, both values suffice.
- **Is there a reason?** Look into the nodes, the brief and `direction` of the prototype. A reason that holds ends the suspicion. One
  that the brief contradicts does not hold.
- **What would change it?** One change that somebody can carry out and check.

One cause is one finding, with all states where it shows. Several causes in one place are several. For a `critical` one, write down the step at which people cannot go on. If
they get there in another way, it is `major`.

A clean design gets no findings to fill the table. Say what you walked through, and `pass`.

## Write

Nothing in the project. Return what the agent file asks for. In the row of a finding:

- Evidence: state and width, the element, what is wrong, and after "so" what happens to whom.
- Recommendation: the one change.

A finished one: [example](references/example.md).

### Main session: record it

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. For a wireframe, only the findings are recorded. For a prototype
or an app, always the verdict too, as the reviewer gave it:

```bash
ux finding <feature> --severity major --nodes <node-id> --evidence "<evidence>" --recommendation "<change>"
ux evidence <feature> ux-critique --verdict <verdict> --by ux-reviewer:<agent-id>
```

Then correct what means `fail` and start the next round with a new agent. An audit changes nothing: it ends with the findings.

## Done when

- Every state was looked at in every width, or is named as not checked.
- Every finding names an element, what happens to whom or both values, and one change.
- The findings and the verdict are recorded as they were given.

## Stop when

- Pictures are missing or, except in an audit, `SCR` nodes. Say which.
- The brief itself is wrong or contradicts the screens, so that nobody can say who is right. Report it as a finding on the brief.
- This is the third `fail` in a row. A person decides how to go on.
