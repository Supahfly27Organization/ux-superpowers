# Example: a place in the swimming course

What `ux-qa` returned for the prototype with which parents enroll a child in a swimming course, shortened, and what the main session did
with it.

## What was looked at

| State | As | Widths |
|---|---|---|
| default, sending, error, success | `html` | 320, 390, 1280 |
| full | `image` | 390 |

`full` came back from outside as a picture, with `open` at its artboard. axe-core 4.14.1 ran in the other four states.

## Found by axe-core

| Severity | Node | Evidence | Recommendation |
|---|---|---|---|
| major | PROTO-enroll-h2vd | 1.3.1, default: the table of courses has cells whose `headers` point to nothing, so parents with a screen reader hear times without the day | Give the row and column heads the IDs that the cells name |

It also gave `color-contrast` as `incomplete` for the white name of the course on the photo. Calculated by hand at the brightest place
behind the letters: 2.1:1, so it is in the next table.

## Found by hand

| Severity | Node | Evidence | Recommendation |
|---|---|---|---|
| critical | PROTO-enroll-h2vd | 3.3.8, signing in: the member number has to be copied from a letter, and pasting is blocked, so parents who mix up digits do not get in | Allow pasting, and offer a link by email |
| major | PROTO-enroll-h2vd | 1.4.3, default: name of the course on the photo, 2.1:1, so parents with weak sight cannot read which course it is | Put the name below the photo |
| major | PROTO-enroll-h2vd | 1.4.10, error, 320 pixels: the message is wider than the screen and has to be scrolled sideways, so parents who zoom in miss which field is wrong | Let the message break into lines |

## The report, in part

The file has all 55. Four of them:

| `id` | `status` | `method` | `note` |
|---|---|---|---|
| 1.3.1 | `fail` | `automated` | axe-core `td-headers-attr`, default: table of courses. Headings, lists and groups of all states read by hand, nothing found |
| 1.4.10 | `fail` | `manual` | All states at 320 pixels: the message in error |
| 2.5.4 | `not-applicable` | `manual` | Nothing reacts to moving the device |
| 1.3.5 | `manual-needed` | `manual` | `autocomplete` is right in the code. Somebody has to try if a phone offers the saved address |

## Still open

- 1.3.5: on a real phone.
- The whole state `full`, except what can be seen on the picture: in the app.

Verdict: fail

## What the main session did

It stored the report as `accessibility/1.json`, let `ux lint enroll` check it, and recorded the four findings and the verdict:

```bash
ux evidence enroll accessibility-design --verdict fail --report docs/ux-superpowers/features/enroll/accessibility/1.json --by ux-qa:<agent-id>
```

To the person it said: "Parents who cannot copy the number do not get in at all, that comes first. Two things nobody has tried yet: the
saved address on a real phone, and the page for a full course, which we have only as a picture."
