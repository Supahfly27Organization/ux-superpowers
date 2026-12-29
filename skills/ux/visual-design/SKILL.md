---
name: visual-design
description: "Use when a new product or a redesign needs a look and a personality of its own, before prototypes: taste, traits, three directions to choose from, and the choice."
---

# Visual design

Find out what this product should feel like, show it in three different directions, and record what the person chose.

## Needs

- **`brief.md` and `SCR` nodes with their states:** required. Without them, stop and name the skill `ux-brief` or `ux-blueprint`.
- **An approved brand, design system, token file or existing interface wins.** A new screen of an existing app inherits its look: stop and
  name the skill `prototype-design`. In a redesign, ask what stays. That is fixed in all directions.
- **The taste of the person:** three to five products that they like and why, one or two that they dislike, rules of the brand. The main
  session asks. Without answers, take the character from the brief, and write under "Assumed" what you guessed about their taste.
- `WIRE` nodes: optional. They settle what is on a screen, not how a direction arranges it.
- **A browser for pictures.** Without one: "pictures: not run, blocked", with the install command for a person to approve.

## Do

### 1. Traits

Write three traits, each as "is, is not". Take from liked products what they do, never how they look. Each trait must show in at least
three of these: type, color, shape, density, motion, imagery, wording, behavior. All three have to be visible in a still picture of each direction. Say
how: "the date is four times as large as the rest", not "clear hierarchy". A trait that changes nothing on the screen goes.

### 2. Three ideas from three places

Without help, everybody dresses one arrangement three times. Read [three directions](references/directions.md) first: what to set aside,
where each idea has to come from, and which table to fill in before any HTML.

### 3. Build each one

1. Take the hardest real screen, with as much content as the brief expects and the longest names. Show two states: the usual one,
   and the one in which the person cannot have what they came for.
2. **Each direction is a page of its own, started from an empty file.** Three stylesheets for one HTML are one direction. Only the facts
   are the same in all three, not their order, arrangement or words.
3. Draw it twice, narrow and wide. The wide window is a layout of its own: see the reference.
4. One thing in each direction is what people remember, the signature. It is loud when somebody starts, succeeds or finds nothing, and quiet
   in errors, payments, dense tables and deleting.
5. No look costs contrast, visible focus, targets of 44 pixels, or less motion for those who ask for it.

### 4. Look at the pictures

Take both states at about 390 and 1440 pixels, and open every picture. Put the three side by side, small and gray:

- Can you still tell them apart? If not, replace one idea, not its colors.
- Which three words would a stranger use? If two are not your traits, make the traits stronger.
- Would the page fit another product, once its name is gone? Does everybody see what to press?
- Is something cut off, squeezed, crossed by a line, smaller than 14 pixels or lost in empty space? Look at both states equally
  strictly. Correct it and look again.

### 5. Let the person choose

Show the pictures side by side. Say what each direction is best at, what it costs, and which one you recommend. The person chooses, or
asks for a change. Then complete `personality.md` and go on with the skill `design-system`.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

- `docs/ux-superpowers/project/personality.md`, with the headings of the example. As long as nobody has chosen, "Choice" says "open" and
  what you recommend.
- `directions/` in the folder of the feature: one HTML file for each direction that opens without a server, and its pictures. Nobody signs
  these sketches, so no node lists them.

An agent without a shell leaves pictures and commands to the main session, and looks at the pictures it gets.

Main session, before the person chooses: give a new agent only the pictures, without names. Ask which three words describe each, and what it
remembers. If it names fewer than two of your traits, correct the direction. After the choice and the tokens:
`ux request project foundation`.

## Done when

- The table of the three directions has no row in which two are alike, and the pictures show it.
- Each direction has pictures of two states, narrow and wide, and you opened them.
- Each trait names three places where it shows, and each is in the pictures.
- Every typeface and color has a reason from this product. `ux lint` looks for it in `personality.md` when a typeface is a default one.
- "Choice" names who chose and why, or says "open".

## Stop when

- The project has a look that somebody approved, and the task does not say that it may change.
- Two answers about taste contradict each other. Ask which counts more, or let two directions answer it differently.
- An idea needs a function that no requirement names. Propose it, do not draw it.
