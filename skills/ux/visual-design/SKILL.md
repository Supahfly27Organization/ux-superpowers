---
name: visual-design
description: "Use when a new product or a redesign needs a look and a personality of its own, before prototypes: taste, traits, three directions to choose from, and the choice."
---

# Visual design

Show what this product could feel like in three directions, before a wireframe fixes what stands where, and record the choice.

## Needs

- **`brief.md`, and `SCR` nodes with states and `behavior`:** required. Without them, stop and name the skill `ux-brief`,
  `ux-blueprint` or `interaction-design`.
- **An approved brand, design system, token file or existing interface wins.** A new screen of an existing app inherits its look: stop
  and name the skill `prototype-design`. In a redesign, what stays is fixed in all directions.
- **The person** names three to five products that they like and why, and one or two that they dislike.
  Without answers, take the character from the brief, and write your guesses under "Assumed".
- **Two new agents and a browser,** from the main session. Without a browser: "pictures: not run, blocked", with the install
  command to approve.

## Do

### 1. What the screen is for

Take the hardest real screen, with as much content as the brief expects and the longest names, in two states: the usual one, and the
one in which the person cannot have what they came for. Write three lines from its `SCR` node: the question that it answers at a
glance, what stays in sight for that, and what comes only when asked for. All three directions keep to them.

### 2. Traits

Write three traits, each as "is, is not", from what liked products do, never how they look. Each has a sign, seen in a still picture within five seconds: "the date is four times as large as the
rest".

### 3. Two directions of your own

Read [three directions](references/directions.md). Of the ideas from its three places, keep those whose largest thing the person
**knows at once, without a key**. Take the best of two places, and fill in the table in `personality.md` before any HTML.

**Color has a job from the start:** the colors of the subject lead, and things that differ in kind differ in color.

### 4. One direction drawn freely

The main session gives a new agent what the reference lists under "The free direction", and nothing else.

### 5. Build and look

1. **Each direction is a page of its own, started from an empty file.** Only the facts and the lines of step 1 are the same.
2. Draw both states at 390 and 1440 pixels. No look costs contrast, visible focus, targets of 44 pixels or reduced motion.
3. Check each picture of yours by "Craft" in the reference. Put all three side by side, small: if one of yours looks like
   another, replace its idea.

### 6. A stranger, then the person

1. Draw the order by lot, as the reference shows. The directions are now 1, 2 and 3, and nobody says which was drawn freely.
2. **Before the person sees them,** the main session shows another new agent all three and says who uses the screen: no names,
   traits or skill. It asks: what would you do first, what did you have to work out, which would you rather work with and why,
   what is the worst fault, is the wide window only the narrow one made wider?
3. Where the stranger had to work something out, or would begin at the wrong place, change the largest thing or what drowns it. The
   free one gets only the stranger's words. Correct once, and ask another agent.
4. Show the person the pictures: what each is best at, what it costs, what the strangers said, and which you recommend. **The
   person chooses.** Without a person, "Choice" says "open" or "by an agent".
5. Then say which one was drawn freely. If it won, write the traits again from its pictures. Write the chosen arrangement into
   `behavior.responsive` of each screen. Next: `wireframe-design`, then `design-system`.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- `docs/ux-superpowers/project/personality.md`.
- `directions/` in the folder of the feature: one HTML file for each direction that opens without a server, and its pictures.
  `ux lint` does not read them: work out the lowest contrast of each as the reference shows.
- `screens.json`, after the choice: only `behavior.responsive` of the `SCR` nodes.

An agent without a shell leaves pictures, contrast, the lot and the new agents to the main session. After wireframes and tokens:
`ux request project foundation`.

## Done when

- Three ideas and three arrangements, each within the lines of step 1. One comes from an agent without traits or skill, or the file
  says that there was none.
- A stranger saw all three before the choice and was right about what to do or read first, or the file says what stayed wrong
  or open.
- Each color has the job that the table names, and kinds can be told apart at a glance.
- `personality.md` has the headings of the example and every row of the table. "Choice" names who chose and why, and the free one.
- `behavior.responsive` says where things stand in the chosen direction.

## Stop when

- An idea needs a function or a rule that no requirement names. Propose it, do not draw it.
