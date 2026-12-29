---
name: visual-design
description: "Use when a new product or a redesign needs a look and a personality of its own, before prototypes: taste, traits, three directions to choose from, and the choice."
---

# Visual design

Three directions to choose from, before any wireframe.

## Needs

- **`brief.md`, and `SCR` nodes with states and `behavior`:** required. Without them, stop and name the skill `ux-brief`,
  `ux-blueprint` or `interaction-design`.
- **An approved brand, design system, token file or existing interface wins.** A new screen of an existing app inherits its look:
  stop and name the skill `prototype-design`, in a new product `design-system`. In a redesign, what stays is fixed.
- **The person** names three to five products that they like, one or two that they dislike, and why. The main session asks.
  Without answers, take the character from the brief, and write your guesses under "Assumed".
- **New agents and a browser,** from the main session. Without a browser: "pictures: not run, blocked", with the install
  command to approve.

## Do

### 1. What the screen is for

Take the hardest real screen, with as much content as the brief expects and the longest names, in two states: the usual one, and
one in which the person cannot have what they came for. Write three lines from its `SCR` node: the question that it answers at a
glance, what stays in sight for that, and what comes only when asked for. Add its use, as a fact: "used all day", "chosen once".

### 2. Traits

Write three traits, each as "is, is not", from what liked products do, never how they look. Each has a sign, seen in a still
picture.

### 3. Two directions of your own

Read [three directions](references/directions.md). **How much picture follows the use,** after the person's taste:

- **Work of every day:** facts lead, in rows or groups to compare, with a small picture of the state in each.
- **What people choose, make or arrange:** the thing itself is large, facts and next step readable beside it.

Of the ideas from its three places, keep those where the person **knows at once, without a key,** what leads. Take the best of two
places, and fill in the table in `personality.md` before any HTML.

### 4. One direction drawn freely

The main session gives a `general-purpose` agent, never one of this plugin, what the reference lists under "The free direction",
and nothing else.

### 5. Build and look

1. **Each direction is a page of its own,** with the same facts and lines of step 1.
2. Draw both states at 390 and 1440 pixels. No look costs contrast, visible focus, targets of 44 pixels or reduced motion.
3. Check each picture of yours by "Craft" in the reference. Then fill in the free one's column: if one of yours is like it,
   change yours.

### 6. A stranger, then the person

1. Draw the order by lot, as the reference shows. The directions are now 1, 2 and 3, also in `personality.md`, and nothing that the
   person sees says which was drawn freely.
2. **Before the person sees them,** the main session shows another new agent all three and says who uses the screen: no names,
   traits or skill. It asks: what would you do first, what did you have to work out, which would you rather work with and why,
   is the wide window only the narrow one made wider?
3. Where the stranger had to work something out, or would begin at the wrong place, change what leads or what drowns it. The
   free one gets only the stranger's words, and a limit that it broke. Correct once, and ask another agent.
4. Show the person the pictures and, in the same words for all three, what each is best at, what it costs and what the strangers
   said. Recommend one. **The person chooses.** A mix or a change is drawn and shown again. Without a person, "Choice"
   says "open" and you stop, or "by an agent" if the task says to go on.
5. Say which one was drawn freely. If it won, write the traits again from its pictures. Write the chosen arrangement into
   `behavior.responsive` of the drawn screen: if `structure` is signed, ask first. Next: `wireframe-design`, then `design-system`.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- `docs/ux-superpowers/project/personality.md`.
- `directions/` in the folder of the feature: one HTML file for each direction that opens without a server, and its pictures.
  Work out the lowest contrast of each.
- `screens.json`, after the choice: only `behavior.responsive` of the drawn `SCR` node.

After wireframes and tokens: `ux request project foundation`.

## Done when

- Three ideas and three arrangements, each within the lines of step 1.
- A stranger saw all three before the choice and knew what to do first, or the file says what stayed open.
- What leads fits the use, no text for the next step is smaller than the running text, and each color has its job.
- `personality.md` has the headings of the example and every row of the table. "Choice" names who chose and why, and the free one.

## Stop when

- Two answers about taste contradict each other. Ask which counts more.
- An idea needs a function or a rule that no requirement names. Propose it, do not draw it.
