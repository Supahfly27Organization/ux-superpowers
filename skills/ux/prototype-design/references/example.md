# Example: is my bike ready?

A repair shop shows customers whether they can fetch their bike today. The brief says: "Like the mechanic who looks up, nods and
says Thursday. Short, certain, a little dry. The dark green of the shop stays." There is no `personality.md`.

The prototype is [example.html](example.html). Open it in a browser, or read it for how one file holds every state. **Do not take
over its look:** it comes from this one shop, and yours has to come from your brief.

## `design.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    {
      "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": [],
      "states": {
        "default": "The day in large letters, the reason for the wait, and when the ticket was last touched",
        "loading": "The number and the word Looking",
        "empty": "One field for the number, and where to find it",
        "error": "There is no ticket with this number. The number stays in the field",
        "success": "Ready, until when the shop is open, and the price",
        "disabled": "The answer to the price cannot be changed once the mechanic has started",
        "permission-denied": { "notApplicable": "Whoever has the number may see the repair" },
        "offline": "The last answer with its time",
        "partial-data": "No day known yet, and what the bike waits for",
        "destructive-action": { "notApplicable": "A no can be changed until the mechanic starts" }
      }
    },
    { "id": "TOK-shop-aaaa", "kind": "TOK", "title": "Shop green: the ground behind the tag", "deps": [], "name": "--color-shop", "value": "#12402f" },
    { "id": "TOK-tag-aaaa", "kind": "TOK", "title": "Manila card: the tag", "deps": [], "name": "--color-tag", "value": "#e9d9a6" },
    { "id": "TOK-ink-aaaa", "kind": "TOK", "title": "Marker on card: text and main button", "deps": [], "name": "--color-ink", "value": "#1d1a12" },
    {
      "id": "TOK-marker-aaaa", "kind": "TOK", "title": "Typeface: narrow and bold, like a marker on a tag", "deps": [],
      "name": "--type-marker", "value": "Avenir Next Condensed, Roboto Condensed, Bahnschrift, Arial Narrow, sans-serif"
    },
    {
      "id": "CMP-tag-aaaa", "kind": "CMP", "title": "Repair tag with the answer",
      "deps": ["SCR-repair-aaaa", "TOK-tag-aaaa", "TOK-ink-aaaa", "TOK-marker-aaaa"],
      "variants": ["day", "question", "ready", "no day"], "rules": "The answer has at most four words. Ready turns the tag white"
    },
    {
      "id": "PROTO-repair-aaaa", "kind": "PROTO", "title": "Prototype of the repair screen",
      "deps": ["SCR-repair-aaaa", "CMP-tag-aaaa", "TOK-shop-aaaa"],
      "files": ["docs/ux-superpowers/features/repair-status/prototype/repair.html"],
      "direction": {
        "world": "A tag of brown card on the handlebar, with a hole and a string. A mechanic with greasy hands writes one word on it",
        "idea": "The screen is that tag. It says one thing, as large as it fits: Thursday, Ready, We need your OK",
        "typeface": "A narrow bold face from the phone itself, because one long word has to fill the tag. Not a handwriting font: it would play the mechanic instead of being as short as one",
        "color": "The green of the shop as the wall behind, brown card, black marker. Not green for ready: people who confuse colors would miss it, so the word changes and the tag turns white",
        "layout": "Everything hangs on the left edge of the tag, in the order in which you ask: when, why, what now. Not a progress bar with five steps: nobody asked how far, only when",
        "volume": "Loud in the one word. Quiet in the price question: same tag, plain sentence, two buttons"
      }
    }
  ]
}
```

The `SCR` node is shown only to make the example complete. It stays in `screens.json`. The smaller tokens of the file are left out.

The reasons fail for a parcel service or a hotel, which is the test: no other product has this tag.

## Screenshots

`screenshots/default-390.png` and one for each other state at 390 pixels, then `default` and `question` at 768 and 1280.
`question` is a part of the default state: the shop asks for an OK. It was drawn first, because it has the longest text and two buttons.

What the first round of pictures showed, and what was changed: "Thursday" broke into two lines on the phone, so the size now follows
the width of the screen.
