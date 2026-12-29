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
- **Pictures** of each state narrow (360 to 390 pixels) and wide (1280 or more), the default and the hardest one also at 768,
  without tool bars or switches that only the prototype has. Of a design from outside, the default state is enough at 768.
  A window that `behavior.responsive` of the screen rules out with a reason needs no picture.
- `brief.md`, `CMP`, `TOK`, `COPY`, `personality.md` and `project/system.html`: optional. Say what was missing.

## Do

### Main session: start the review

1. Take the pictures. Name each file by its state and width, such as `error-390.png`. Say which state you took as the hardest.
   Add some of `system.html` and of up to three approved screens: [the same things](references/same-things.md) says which.
2. Start a new agent `ux-superpowers:ux-reviewer` with the name of the feature, the check `ux-critique`, the folder of the pictures and
   what they show: wireframe, prototype or app. What else to say, and what not, stands under "Reviews" in step 5 of
   [file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#5-design).

### Reviewer: critique

The agent file has the order, the grades and what means `fail`. To find something:

1. **Know what you have.** A wireframe is judged by order, content, words and ways, not by color or typeface.
   Of an artboard that is only a picture, judge words, order and look, name the rest as not checked: that alone is no `not-verified`.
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

One cause is one finding, with all states where it shows. Several causes in one place are several. For a `critical` one, write down the
step at which people cannot go on. If they get there in another way, it is `major`.

## Write

Nothing in the project. Return what the agent file asks for, and what you walked through. In the row of a finding, the evidence answers
"Where?" and "Who?", and the recommendation "What would change it?": [example](references/example.md).

### Main session: record it

For a wireframe and in an audit, only the findings are recorded. For a prototype or an app, always the verdict too, as the reviewer gave
it. The commands, and what comes after a `fail`, are in step 5 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#5-design). There,
`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. An audit changes nothing: it ends with the findings.

## Done when

- Every picture that "Needs" asks for was looked at, or is named as missing.
- Every finding names an element, what happens to whom or both values, and one change.
- The findings and the verdict are recorded as they were given.

## Stop when

- Pictures are missing or, except in an audit, `SCR` nodes. Say which.
- The brief itself is wrong or contradicts the screens, so that nobody can say who is right. Report it as a finding on the brief.
