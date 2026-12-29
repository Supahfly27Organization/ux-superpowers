---
name: visual-design
description: "Use when a new product or a redesign needs a look and a personality of its own, before prototypes: taste, traits, three directions to choose from, and the choice."
---

# Visual design

Find out what this product should feel like, show it in three directions, and record the choice.

## Needs

- **`brief.md` and `SCR` nodes with their states:** required. Without them, stop and name the skill `ux-brief` or `ux-blueprint`.
- **An approved brand, design system, token file or existing interface wins.** A new screen of an existing app inherits its look: stop
  and name the skill `prototype-design`. In a redesign, ask what stays. That is fixed in all directions.
- **The taste of the person:** three to five products that they like and why, one or two that they dislike, rules of the brand. The main
  session asks. Without answers, take the character from the brief, and write your guesses under "Assumed".
- `WIRE` nodes: optional. They settle what is on a screen and which facts and actions matter most, not its arrangement.
- **A browser for pictures.** Without one: "pictures: not run, blocked", with the install command to approve.

## Do

### 1. Traits

Write three traits, each as "is, is not". Take from liked products what they do, never how they look. No two
could be mixed up. Each would be wrong for a bland page, and for some other good product. Each must show in at least three of these: type,
color, shape, density, motion, imagery, wording, behavior. For each, write its sign, seen in a still picture within five seconds:
"the date is four times as large as the rest".

### 2. Three ideas that carry the traits

Read [three directions](references/directions.md). Collect ideas from three places. Keep those whose largest thing the person **knows
at once, without a key**, and that show what to do or read first. From each place, take the one that carries most of the traits. Then
fill in every row of its table in `personality.md`, before any HTML.

### 3. Build each one

1. Take the hardest real screen, with as much content as the brief expects and the longest names. Show two states: the usual one,
   and the one in which the person cannot have what they came for.
2. **Each direction is a page of its own, started from an empty file.** Only the facts are the same in all three, not their order,
   arrangement or words. At least two arrange the screen in another way than the wireframe.
3. Draw both states narrow and wide, at 390 and 1440 pixels.
4. No look costs contrast, visible focus, targets of 44 pixels or reduced motion.

### 4. Look, let a stranger look, correct

1. Go through "Craft" in the reference with every picture. Then put the three side by side, small and gray: if
   two look alike, replace one idea.
2. The main session gives a new agent the pictures and who uses the screen, without names, traits or this skill. It asks: what
   would you do first, what did you have to work out, which would you rather work with and why, what is the worst fault, is
   the wide window only the narrow one made wider?
3. Where the stranger had to work something out, or would begin at the wrong place, change the largest thing or what drowns it.
   Correct once, and ask another agent.

### 5. Let the person choose

Show the pictures. Say what each direction is best at, what it costs and what the strangers said. Recommend the one that
they would rather work with, or say why not.
After the choice, or a change and a new look, complete `personality.md` and go on with the skill `design-system`. A choice
that arranges the screen differently goes back into `behavior.responsive` and the wireframe.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- `docs/ux-superpowers/project/personality.md`.
- `directions/` in the folder of the feature: one HTML file for each direction that opens without a server, and its pictures.

`ux lint` does not read `directions/`: work out the lowest contrast of each direction as the reference shows.

An agent without a shell leaves pictures, contrast and the stranger to the main session. After the choice and the tokens:
`ux request project foundation`.

## Done when

- The pictures show three ideas and three arrangements.
- A stranger said for each direction what to do or read first, and was right, or the file says what stayed wrong or open, and
  which they would rather work with.
- Both wide states of each direction show something that the narrow ones do not.
- Cover the largest thing: ground, type and edges still say whose product this is. The typeface of the system and white round boxes
  on gray, without a reason from this product, say nothing.
- `personality.md` has the headings of the example and the table with every row. "Choice" names who chose and why, or says "open".

## Stop when

- The project has a look that somebody approved, and the task does not say that it may change.
- Two answers about taste contradict each other. Ask which counts more, or let two directions answer it differently.
- An idea needs a function or a rule that no requirement names. Propose it, do not draw it.
