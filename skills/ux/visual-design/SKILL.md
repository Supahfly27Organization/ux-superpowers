---
name: visual-design
description: "Use when a new product or a redesign needs a look and a personality of its own, before prototypes: taste, traits, three directions to choose from, and the choice."
---

# Visual design

Find out what this product should feel like, show it in three different directions, and record what the person chose.

## Needs

- **`brief.md` and `SCR` nodes with their states:** required. Without them, stop and name the skill `ux-brief` or `ux-blueprint`.
- **An approved brand, design system, token file or existing interface wins.** A new screen of an existing app inherits its look: stop
  and name the skill `prototype-design`. In a redesign, ask what stays. That is fixed in all directions.
- **The taste of the person:** three to five products that they like and why, one or two that they dislike, rules of the brand. The main
  session asks. Without answers, take the character from the brief, and write your guesses under "Assumed".
- `WIRE` nodes: optional. They settle what is on a screen, not how a direction arranges it.
- **A browser for pictures.** Without one: "pictures: not run, blocked", with the install command for a person to approve.

## Do

### 1. Traits

Write three traits, each as "is, is not". Take from liked products what they do, never how they look. The three are far apart: no two
could be mixed up. Each would be wrong for a bland page, and for some other good product. Each must show in at least three of these: type,
color, shape, density, motion, imagery, wording, behavior. For each, write what somebody sees in a still picture within five seconds: "the
date is four times as large as the rest". A trait that no picture can show goes.

### 2. Three ideas that carry the traits

Read [three directions](references/directions.md). Collect ideas from three places. From each, take the one whose **largest thing on the
screen carries at least two traits by itself**. If none does, look for another idea. Then fill in the table there, before any HTML.

### 3. Build each one

1. Take the hardest real screen, with as much content as the brief expects and the longest names. Show two states: the usual one,
   and the one in which the person cannot have what they came for.
2. **Each direction is a page of its own, started from an empty file.** Three stylesheets for one HTML are one direction. Only the facts
   are the same in all three, not their order, arrangement or words.
3. Draw both states narrow and wide, at about 390 and 1440 pixels. The wide window is a layout of its own.
4. No look costs contrast, visible focus, targets of 44 pixels, or less motion for those who ask for it.

### 4. Look, let a stranger look, correct

1. Go through "Craft" in the reference with every picture, and correct what you find. Then put the three side by side, small and gray. If
   two look alike, replace one idea, not its colors.
2. The main session gives a new agent only the pictures, without names, traits or this skill. It asks: which three words describe each as
   a person, what do you remember, what is the worst fault, is the wide window only the narrow one made wider?
3. Compare the words with the traits. A word from the side "is not" counts as missing. Below two, change the largest thing or what drowns
   it, not the details. Redraw a wide window that is only wider. Correct once, and ask another new agent.

### 5. Let the person choose

Show the pictures side by side. Say what each direction is best at, what it costs, what the strangers said, and which one you recommend.
After the choice, complete `personality.md` and go on with the skill `design-system`.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- `docs/ux-superpowers/project/personality.md`, with the headings of the example. Until somebody chooses, "Choice" says "open" and what
  you recommend.
- `directions/` in the folder of the feature: one HTML file for each direction that opens without a server, and its pictures. No node
  lists them.

`ux lint` does not read `directions/`. Work out the contrast of each text as the reference shows, and write down the lowest
value of each direction.

An agent without a shell leaves pictures, contrast and the stranger to the main session. After the choice and the tokens:
`ux request project foundation`.

## Done when

- No row of the table has two cells that are alike, and the pictures show it.
- A stranger who did not know the traits named at least two of them for each direction, in the same or similar words. If not, the
  file says what the stranger said instead.
- Both wide states of each direction show something that the narrow ones do not.
- Every typeface and color has a reason from this product.
- "Choice" names who chose and why, or says "open".

## Stop when

- The project has a look that somebody approved, and the task does not say that it may change.
- Two answers about taste contradict each other. Ask which counts more, or let two directions answer it differently.
- An idea needs a function or a rule that no requirement names. Propose it, do not draw it.
