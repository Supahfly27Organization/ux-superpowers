# The same things on other screens

A screen can be good alone and still look as if somebody else had made it. So compare it with `docs/ux-superpowers/project/system.html` and with
the approved screens that the task names.

## What to choose

Main session: take up to three screens whose `design` is `passed` (`ux status`) and that show the same kind of content: a list beside a list, a form
beside a form. Give their pictures at the same widths, in the states that both have, and the name of their feature. Add a picture of
`system.html`, narrow and wide, if there is one.

| What is there | Compare with |
|---|---|
| The page and approved screens | Both. If they differ from each other, the page counts |
| Only the page, as for the first screen of a product | The page |
| An app without the page | Its two or three closest screens, also when nobody approved them |
| An audit | The screens of the app with each other. What most of them do counts |
| Nothing | Say so in one sentence. It is no finding, and it lowers no verdict |

## How to compare

1. List the parts that both have: the head of the page, table or list, sorting, filters, buttons, fields, the empty state, messages, and how dates,
   amounts and states are written.
2. Go part by part and put the pictures side by side, at the same width. Look at typeface, size and weight, distances, corners, lines, color, alignment, order
   and words. Then at behavior: what a press does, where the mark for sorting stands, what opens in place and what on a page of its own, where a
   message appears.
3. Look into the files too, those of the `PROTO` nodes or of the app: a small difference is easier to read in the style than to see. The same thing under a new class
   or as a second `CMP` node is a finding, even if it looks alike today.

## Is it a finding?

**Look for the reason first.** It can stand in `rationale` or `direction` of a node, in the brief, or in the entry on the page ("Why new: ..."). The content can be
one: a table with one row needs no sorting. "It looks better here" is none.

| The difference | Grade |
|---|---|
| has a reason that holds | no finding |
| changes how something is used: another place, another word for the same action, another way to sort or to go back | `major` |
| makes a part look like another kind of part, such as a choice that looks like a button | `major` |
| is only seen: a size, a distance, a corner, a weight, the form of a date or an amount | `minor` |

The table also grades a difference from a signed `CMP`, `TOK` or `COPY` node. That it is signed does not make a look `major`.
Of a wireframe, compare only order, words and behavior.

Name both places and both values: "Rows are 40 pixels high here and 48 in orders." What the older screen does worse is no finding on this one: propose a change
of the system. Other content is no difference, and neither is a part that only one of them has.
