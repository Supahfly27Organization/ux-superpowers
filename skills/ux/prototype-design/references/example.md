# Example: is my bike ready?

A repair shop has a website. A new screen shows customers whether they can fetch their bike today. The brief says: "Like the
mechanic who looks up, nods and says Thursday. Short, certain, a little dry. The dark green and the logo of the shop stay." There is
no `personality.md`, and no node records the look.

## What is there

`src/styles/tokens.css` has the green, a near-black and a narrow bold typeface. `src/ui/` has the header and `Button.tsx`, square with
a thick edge. The pictures of the home page and the contact page show white text on green and hardly anything else. Nothing on the site
shows one large answer.

The prototype is [example.html](example.html). Open it in a browser, or read it for how one file holds every state. **Do not take
over its look:** it comes from this one shop, and yours comes from the interface that you extend.

## `design.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    {
      "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": [],
      "states": {
        "default": "The day in large letters, the reason for the wait, and when the ticket was last touched. A question of the shop about the price comes first",
        "loading": "The number and the word Looking. As in every state, the phone number of the shop stands below",
        "empty": "No number typed yet: one field, and where the number is on the ticket",
        "error": "There is no ticket with this number, and the number stays in the field. An answer about the price that did not arrive: the question again, and that it has to be sent again",
        "success": "Ready: until when to come today, and the price. After a yes to the price: thanks, and the day",
        "disabled": "The answer about the price cannot be changed once the mechanic has started. A sentence says so",
        "permission-denied": { "notApplicable": "Whoever has the number may see the repair. There are no accounts" },
        "offline": "The last answer with its time, and that it may be out of date",
        "partial-data": "No day known yet: says what the bike waits for, and that the shop will know more after that",
        "destructive-action": "A no ends the extra work. It can be changed until the mechanic starts, so there is no extra question"
      }
    },
    { "id": "TOK-shop-aaaa", "kind": "TOK", "title": "Shop green: the ground behind the tag", "deps": [],
      "name": "--color-shop", "$type": "color", "$value": "#12402f", "places": ["src/styles/tokens.css:3"] },
    { "id": "TOK-onshop-aaaa", "kind": "TOK", "title": "Text, lines and focus on the green", "deps": [],
      "name": "--color-on-shop", "$type": "color", "$value": "#fff", "places": ["src/styles/tokens.css:4"], "pairs": [{ "on": "TOK-shop-aaaa", "use": "text" }] },
    { "id": "TOK-ink-aaaa", "kind": "TOK", "title": "Near-black: text, main button and focus on the tag", "deps": [],
      "name": "--color-ink", "$type": "color", "$value": "#1d1a12", "places": ["src/styles/tokens.css:5"],
      "pairs": [{ "on": "TOK-tag-aaaa", "use": "text" }, { "on": "TOK-card-aaaa", "use": "text" }] },
    { "id": "TOK-tag-aaaa", "kind": "TOK", "title": "New. Brown card: the tag, and text on the main button", "deps": [],
      "name": "--color-tag", "$type": "color", "$value": "#e9d9a6", "pairs": [{ "on": "TOK-ink-aaaa", "use": "text" }] },
    { "id": "TOK-card-aaaa", "kind": "TOK", "title": "New. White card: the tag of a bike that is ready, and the field", "deps": [],
      "name": "--color-card", "$type": "color", "$value": "#f7f3e6" },
    { "id": "TOK-inksoft-aaaa", "kind": "TOK", "title": "New. Which bike it is", "deps": [], "name": "--color-ink-soft", "$type": "color", "$value": "#57503a",
      "pairs": [{ "on": "TOK-tag-aaaa", "use": "text" }, { "on": "TOK-card-aaaa", "use": "text" }] },
    { "id": "TOK-string-aaaa", "kind": "TOK", "title": "New. The ring around the hole of the tag, only decoration", "deps": [],
      "name": "--color-string", "$type": "color", "$value": "#c79a52" },
    {
      "id": "TOK-marker-aaaa", "kind": "TOK", "title": "Typeface of the site, narrow and bold", "deps": [], "name": "--type-marker", "$type": "fontFamily",
      "$value": ["Avenir Next Condensed", "Roboto Condensed", "Bahnschrift", "Arial Narrow", "sans-serif"], "places": ["src/styles/tokens.css:9"]
    },
    {
      "id": "CMP-tag-aaaa", "kind": "CMP", "title": "Repair tag with the answer",
      "deps": ["SCR-repair-aaaa", "TOK-tag-aaaa", "TOK-card-aaaa", "TOK-string-aaaa", "TOK-ink-aaaa", "TOK-inksoft-aaaa", "TOK-marker-aaaa"],
      "variants": ["day", "question", "ready", "no day"], "rules": "The answer has at most four words. Ready turns the tag white"
    },
    {
      "id": "CMP-past-aaaa", "kind": "CMP", "title": "List of what was done so far", "deps": ["SCR-repair-aaaa", "TOK-onshop-aaaa"],
      "variants": ["behind a press", "open below", "open beside"], "rules": "The oldest line first. A state without a ticket has no list"
    },
    {
      "id": "CMP-button-aaaa", "kind": "CMP", "title": "Button", "deps": ["SCR-repair-aaaa", "TOK-ink-aaaa"],
      "exists": "src/ui/Button.tsx", "variants": ["main", "quiet"], "states": ["busy", "off"]
    },
    {
      "id": "PROTO-repair-aaaa", "kind": "PROTO", "title": "Prototype of the repair screen",
      "deps": ["SCR-repair-aaaa", "CMP-tag-aaaa", "CMP-past-aaaa", "CMP-button-aaaa", "TOK-shop-aaaa"],
      "files": ["docs/ux-superpowers/features/repair-status/prototype/repair.html"],
      "direction": {
        "inherits": "Header, green ground, near-black and the narrow bold typeface from src/styles/tokens.css. Buttons from src/ui/Button.tsx, square with a thick edge",
        "new": "Two parts. The first is the repair tag. Nothing on the site shows one large answer. It is the tag of brown card that hangs on the handlebar of each bike in the shop, and it says one thing as large as it fits: Thursday, Ready, We need your OK. It is made of the typeface and the near-black of the site, with four new colors: brown card, white card, the ring and a softer ink. The second is the list of what was done so far, in the white of the site",
        "wide": "Answer and list side by side, because who calls from a desk asks what was done and what it costs. The layout changes at 62rem, where the longest line of the list fits beside the tag. Without a ticket there is one field and nothing to list, so the rest stays empty",
        "why": "People look for ten seconds. Everything hangs on the left edge in the order in which they ask: when, why, what now. No progress bar: nobody asked how far, only when. Not green for ready, because the ground is green and people who confuse colors would miss it: the word changes and the tag turns white",
        "volume": "Loud in the one word. Quiet in the question about the price: same tag, plain sentence, two buttons"
      }
    }
  ]
}
```

The `SCR` node is shown only to make the example complete. It stays in `screens.json`. The smaller tokens of the file are left out.

Four of the eight tokens and the button exist. The person sees in `new` what they agree to: two parts and four colors. The first look was
at the tokens of the site: white text and near-black already did every job that is not card.

## Screenshots

`screenshots/default-390.png` and `default-1280.png`, and the same two for each other address, then `default` and `question` at 768. The
file has thirteen addresses: the nine states that apply, and `question`, `answering`, `not-sent` and `thanks` around the question of the
shop. `question` was drawn first, narrow and wide, because it has the longest text and two buttons. The other twelve came when both stood.

What the first round of pictures showed, and what was changed:

- The wide window was the phone, stretched: a tag of 960 pixels, a third of it empty, and the list behind a press. Now the list stands open
  beside it.
- "Thursday" broke into two lines on the phone, so the size now follows the width of the tag.
- Next to the contact page, the buttons were rounder than those of the site: they are square now.
