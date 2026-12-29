# Example: the ticket counter of a small theater

The program for the ticket counter grew for four years. The next feature is a seat map, and the task says: "Write down what we have, so that
the seat map looks like the rest."

`ux tokens` found eleven variables. A search through the components found nine more values that nobody had named, among them two shades of red
and three widths of gaps.

From `tokens.json`:

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    {
      "id": "TOK-ground-h3qk", "kind": "TOK", "title": "Ground of every page", "deps": [],
      "name": "--ground", "$type": "color", "$value": "#fdfcf9", "places": ["src/theme.css:3"]
    },
    {
      "id": "TOK-ink-m5tw", "kind": "TOK", "title": "Text", "deps": [],
      "name": "--ink", "$type": "color", "$value": "#22252b", "places": ["src/theme.css:4"],
      "pairs": [{ "on": "TOK-ground-h3qk", "use": "text" }]
    },
    {
      "id": "TOK-curtain-r7da", "kind": "TOK", "title": "Main action and the chosen evening", "deps": [],
      "name": "--curtain", "$type": "color", "$value": "#a3202c", "places": ["src/theme.css:6", "src/evening/Day.css:12"],
      "pairs": [{ "on": "TOK-ground-h3qk", "use": "text" }],
      "notes": "Open: TOK-soldout-x2bn is almost the same red and means something else."
    },
    {
      "id": "TOK-soldout-x2bn", "kind": "TOK", "title": "Sold out, on the plan of the week", "deps": [],
      "$type": "color", "$value": "#b02a30", "places": ["src/week/Week.tsx:41"],
      "pairs": [{ "on": "TOK-ground-h3qk", "use": "text" }],
      "notes": "Open: see TOK-curtain-r7da."
    }
  ]
}
```

From `components.json`:

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    {
      "id": "CMP-datefield-k4wc", "kind": "CMP", "title": "Date field with a calendar", "deps": ["TOK-ink-m5tw", "TOK-curtain-r7da"],
      "exists": "src/ui/DateField.tsx", "states": ["default", "focus", "error", "disabled"], "callers": 6,
      "notes": "Open: CMP-daypicker-u6vz does the same."
    },
    {
      "id": "CMP-daypicker-u6vz", "kind": "CMP", "title": "Row of days in the refund window", "deps": ["TOK-ink-m5tw"],
      "exists": "src/refund/DayPicker.tsx", "states": ["default"], "callers": 1,
      "notes": "Open: see CMP-datefield-k4wc. This one has no focus style and no error."
    }
  ]
}
```

The questions, as the main session asked them:

1. **Two reds, `#a3202c` (14 places) and `#b02a30` (1 place).** One says "press here", the other "sold out". On the plan of the week they stand
   next to each other and nobody can tell them apart. Recommended: keep the first for actions, and show "sold out" in gray with a line
   through it. One screen would change.
2. **`DateField` and `DayPicker`.** Is there a reason that refunds show a row of days? If yes, it stays and gets focus and error. If no,
   refunds can use `DateField`. Recommended: ask the people at the counter first, because the row takes one press and the calendar two.
3. **Gaps of 11, 12 and 13 pixels.** 12 stands in 31 places, the others in two each. Recommended: 12 everywhere. Nobody would see it.

The answers: yes to 1. To 2: "We made the row because refunds are almost always for yesterday. Keep it." To 3: yes.

So one of three "duplicates" was wanted. Then `TOK-soldout-x2bn` got `"decided": "The head of the counter, 9 May: becomes gray with a line"`. The
code changed later, in a task of its own.

**What was turned down in the first draft:** a node with `"replacedBy": "CMP-datefield-k4wc"` in `CMP-daypicker-u6vz`. It looked helpful, and the
next agent would have removed the row.
