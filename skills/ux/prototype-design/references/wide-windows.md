# Wide windows

A reviewer gets each wide picture alone and asks: what can people see at once or do only here, and what fills the space beside and below the
main content? Answer both before you draw, in `direction.wide`, one sentence for each screen.

Narrow is about 360 pixels, medium 768 and wide 1280, unless the brief names other windows.

## What the room is for

Start with `behavior.responsive.wide` of the screen. If it says nothing that a picture can show, look at the task:

| At a desk, people | The wide window shows |
|---|---|
| compare several things | the things side by side, the same fact on the same line |
| work through many, one after the other | the list, and beside it the one in hand |
| change something that has consequences | what it changes, beside the fields |
| decide, or explain it to somebody | the reasons and what happened before, open instead of behind a press |

Only content that a requirement or a state names. Never invent a statistic, a tip or a picture to fill the room. Larger type, wider boxes
and the same list in more columns are no layout of their own.

## Where the layout changes

Make the window slowly narrower and stop where the content breaks: the longest name wraps, a column is smaller than its longest value, a
line of text passes 75 characters. That is the width in the media query, in `rem`, with a comment that says what breaks there. 768 and
1024 are the widths of devices and know nothing about your content. A part that stands in columns of different widths follows its own
column: a container query. Then take pictures just below and just above that width, too.

## What stays

- **Order.** Steps, days, sizes and levels run in one row or in one column. Seven days in a grid of four and three are read wrongly. If the row
  is too long, shorten the words or take the column.
- **Reading.** From left to right and top to bottom comes the same order as in the narrow window, and the keyboard follows it.
- **Closeness.** An action stands next to what it acts on, not at the far edge. A field is as wide as what people type into it. Parts of one
  group are not pulled apart to fill the window.
- **The frame** of an existing app: its largest width, its columns.
- **The columns in every state.** While something loads, fails or is missing, the main part does not jump to another place. A column that has
  nothing to say in a state is closed there, or says what will come.

## When it stays empty

Sometimes there is nothing to add: one number is typed and one answer comes back. Then the reason is a fact about the content or the task, and
you write it in `direction.wide`: "One question and two answers, and nothing that people compare first".

"It is calm", "it keeps the focus" and "most people have a phone" are no reasons: they fit every screen. If the fact cannot be named, look at the
table again.

An empty window is still arranged. The group stays together at the width that it needs, starts at the line where the page frame starts, and
stands on the first screen.
