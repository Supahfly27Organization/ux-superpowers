# Three directions that are really three

## First, set the usual aside

Write down in a few lines, before anything else:

- **The page that you would draw without thinking:** what stands on top, how the items are arranged, where the button is. For most apps that
  is a title, a filter, and a column of rows or cards with a button at the right.
- **The first object that comes to mind:** what the app replaces, or what stands where people use it. Everybody has this idea.
- **The usual looks:** equal white cards with round corners and soft shadows; a blue or violet button; cream paper with a serif and a
  rust-red accent; black with one neon color; small gray capitals above each heading; a large number with a small label.
- **The usual three:** a chart of the list, one huge sentence on a colored ground, and a small picture for each item. Whoever hurries
  through the table below gets these. At most one of them may stay, and only if it carries the traits better than anything else.

None of the directions may be one of the first two. A look from the third line needs a reason that only this product has. A product that
the person likes is no such reason.

## Ideas from three places

Collect at least three ideas from each place, as sentences with a verb: "The heavier a parcel is, the lower it lies". A noun such as "a
notebook" is a costume.

| Place | Ask |
|---|---|
| **1. The question** | What do people want to know or decide here? What would make the answer visible before anybody reads? It can be an order, a gap, a place, a change, a size, or one thing alone |
| **2. The person** | How would the best person at this job help somebody who stands in front of them? What do they put on the table first, what do they hold back, what do they say? |
| **3. Another world** | Who has the same problem in a trade far away? How do they sort, mark and close things? Take their rule, not their surface: no wood, no paper, no screws. List five trades, and none that people see where they use the app |

A place says where an idea comes from, not what it looks like. The app may say what it knows. It may choose for the person only if a
requirement gives the rule.

**Then choose by the traits.** For each idea, imagine the largest thing on the screen, alone, without color and without the name of the
product. Which of the traits would a stranger name? Take the idea with two or more. "Generous" is a thing that is larger than it has to be,
not a soft background. "Exact" is a mark at one precise place, not a technical typeface.

**Then ask what drowns it.** Shapes, ground and type have a character of their own, and a stranger hears the strongest of them. Cover the
largest thing: what does the rest say? Write down the word that a stranger would say by mistake, and change what causes it.

## The table, before any HTML

| | 1 | 2 | 3 |
|---|---|---|---|
| Idea, as a sentence | | | |
| Largest thing, and the two traits that it carries | | | |
| Where the third trait shows | | | |
| Arrangement, narrow | | | |
| Arrangement, wide | | | |
| Usual state: only the wide picture shows | | | |
| Lost state: only the wide picture shows | | | |
| Items in the first view of a phone | | | |
| How a choice is made | | | |
| Typeface on each system of the brief, and its reason from this product | | | |
| Ground and colors | | | |

Read each row across. Two cells that say the same in other words, such as "list" and "table", are alike: change the idea. No cell stays
empty. Colors and typefaces come last, because they are the easiest way to look different without being it. All three must be able to win.

## The wide window

A wide window is not a phone with more air. Something has to be visible in the still picture that the narrow one does not have, such as:

- a second dimension, for example people across and their tasks down
- everything at once, where the phone shows one after the other
- the choice and its consequence side by side
- what comes before and after the current step

What appears only when somebody points or presses does not count. Neither do larger type, larger boxes, the same list in more columns, or
the controls at the side.

**When the person cannot have what they came for,** the usual view stays where it was, and the loss is marked in it, at its place. The
message stands next to that place, and what is still possible stays in the view. A new page with a sentence at the left and a button at
the right is the usual way out, and it loses the idea.

Cover the text and look at the shapes. Could it be the narrow page, moved, enlarged or cut in two? Draw it again. If there is little
content, it stays together in one group. Never pull its parts apart to fill the window. Lines of text stay below 80 characters.

## Type and color

- **Name the typeface for each system of the brief,** as in "Constantia on Windows, Charter on Apple, Noto Serif on Android", and why it
  fits this product. The default font of a system needs a reason too, and "it is there" is none. No two directions share one on any system.
  Android has little more than Roboto, Roboto Condensed and Noto Serif, and many typefaces come with Office and not with Windows. If the
  systems have nothing that fits, propose a font file with an open license that ships with the app: name it, its license, and what the
  picture shows in its place. Load nothing from a font service, and download nothing without a yes.
- One family or two. At most six sizes, with clear steps. The type carries more of the character than the colors.
- Give each color one job. Say in one sentence where and in what light people look at this screen: that decides between light and dark.
- Contrast is 4.5 for text, and 3 for large text, icons and edges. This prints it, with the plugin's folder in place of the variable:
  `node -p "require('${CLAUDE_PLUGIN_ROOT}/scripts/lib/color.cjs').contrast('#5b5f66', '#f4f1ea')"`

## Craft

An idea is not yet a good-looking page. Look at each picture only for this, before anybody else sees it:

1. **Lines.** Follow every left edge, right edge and baseline with a ruler. What belongs together starts on the same line, also across
   neighboring columns. Nothing breaks the grid without a reason, nothing crosses a text.
2. **Order.** Squint. One thing comes first, one second, all else is quiet. What repeats on every item drowns the items: make the thing
   itself the target, or the control quiet. An action stays next to what it acts on, and everybody sees that it can be pressed.
3. **Twice.** Cross out every word, line and mark that says what is said already, in the same row or in the heading above it.
4. **Distance.** Things that belong together stand closer than things that do not. Use one row of distances, and no gap by accident.
5. **Small things.** No text below 14 pixels, figures of equal width in columns, no single word on a last line, equal heights in a row.

Then ask: would this page look poor next to the products that the person likes? Say where, and correct that first.
