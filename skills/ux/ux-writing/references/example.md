# Example: is my bike ready?

A repair shop has a website. A new screen shows customers whether they can fetch their bike today. The brief says: "Like the mechanic
who looks up, nods and says Thursday. Short, certain, a little dry", German and English, phone first. There is no `personality.md`, so
the voice comes from the brief and from the texts of the site, which say "bike" and "shop", never "bicycle" or "store". The feature has no
`COPY` node yet, so nothing approved has to stay.

## `copy.json`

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
        "success": "Ready: until when to come today, and the price. After a yes to the price: thanks, and the day. After a reload the answer stands there, not the question",
        "disabled": "The answer about the price cannot be changed once the mechanic has started. A sentence says so",
        "permission-denied": { "notApplicable": "Whoever has the number may see the repair. There are no accounts" },
        "offline": "The last answer with its time, and that it may be out of date",
        "partial-data": "No day known yet: says what the bike waits for, and that the shop will know more after that",
        "destructive-action": "A no ends the extra work. It can be changed until the mechanic starts, so there is no extra question"
      }
    },
    {
      "id": "COPY-repair-aaaa", "kind": "COPY", "title": "Texts of the repair screen", "deps": ["SCR-repair-aaaa"],
      "voice": {
        "from": "The part Character of brief.md, and the home and contact pages",
        "rules": ["The answer first, the reason second", "Short sentences with a verb. Certain, or not said at all", "Dry, never cheerful: no exclamation marks", "The shop is \"we\", the customer is \"you\""],
        "volume": "One dry line where no number is typed yet. Plain where it is about the price, a mistake or a wait",
        "words": { "ticket": "The paper with the number. Not \"order\" or \"job\"", "ready": "Can be fetched now. Not \"done\" or \"finished\"", "extra work": "What was not agreed at the start" }
      },
      "strings": {
        "ticket": { "text": "Ticket {number}", "note": "{number} has four digits: 4127" },
        "phone": { "text": "Something wrong? Call {phone}, today until {time}.", "note": "In every state. {phone}: 030 5550 142, stays left to right. {time} is when the shop closes: 6 pm" },
        "default.day": { "text": "{weekday}", "note": "The answer, very large. Longest in German: Donnerstag", "max": 15 },
        "default.from": { "text": "from {time}", "note": "Below the weekday, a line of its own. {time}: 4 pm" },
        "default.waitsFor": { "text": "What we are waiting for: {part}", "note": "{part} is a name from the list of the mechanics: brake pads. The colon keeps it out of the sentence, so its gender and case do not matter" },
        "default.touched": { "text": "Last looked at: {when}", "note": "When a mechanic last changed the ticket. {when} is a date and time, written by the app: today, 9:20" },
        "default.question.title": { "text": "We need your OK", "note": "Very large. The shop asks about extra work", "max": 26 },
        "default.question.price": { "text": "{extra} more, {total} in total", "note": "{extra}: 28 EUR. {total}: 73 EUR. Longest: 1,250 EUR" },
        "default.question.effect": { "text": "With a yes until {time}, the bike is ready on {weekday}. Until you answer, it waits.", "note": "A mechanic enters both. {time}: 2 pm. {weekday}: Thursday" },
        "default.question.yes": { "text": "Yes, do it", "note": "Button. Agrees to the extra work and its price", "max": 24 },
        "default.question.no": { "text": "No, leave it out", "note": "Button. The repair goes on without the extra work", "max": 24 },
        "loading": { "text": "Looking" },
        "empty.title": { "text": "We know your bike by its number", "note": "The one dry line: the shop knows bikes, not names" },
        "empty.label": { "text": "Ticket number" },
        "empty.hint": { "text": "Four digits, at the top of the paper ticket" },
        "error.unknown.text": { "text": "We have no ticket {number}. Check the four digits on the paper.", "note": "The list answered and does not have it. {number}: 4172" },
        "error.answer.title": { "text": "We do not know if your answer arrived", "note": "The app sent it and heard nothing for 10 seconds" },
        "error.answer.text": { "text": "Send it again, or call us." },
        "error.answer.button": { "text": "Send again", "max": 24 },
        "success.ready": { "text": "Ready", "note": "Very large. A mechanic marked the ticket, at most a minute ago", "max": 15 },
        "success.until": { "text": "Come until {time} today", "note": "{time}: 6 pm, from the opening hours" },
        "success.price": { "text": "{total}, by card or in cash. Bring the ticket.", "note": "{total}: 73 EUR" },
        "success.thanks": { "text": "Your yes is with us", "note": "The list confirmed it. Also after a reload" },
        "disabled.answer": { "text": "The mechanic has started, so the answer cannot be changed here. Call us if it is wrong." },
        "offline.text": { "text": "No connection. This is from {when} and may have changed.", "note": "{when}: today, 9:20" },
        "partial-data.title": { "text": "No day yet", "note": "Very large", "max": 15 },
        "partial-data.text": { "text": "We will know the day when the part is here." },
        "destructive-action.no": { "text": "We leave it out. You can change this until the mechanic starts.", "note": "After a no that the list confirmed" }
      },
      "assumptions": ["Weekdays, times and prices are written by the app for each language. The developer can confirm it"]
    }
  ]
}
```

The `SCR` node is shown only to make the example complete. It stays in `screens.json`.

## What the question "how does the app know?" changed

| First version | Why it can be false | Now |
|---|---|---|
| "Your answer did not arrive. Send it again." | Nothing came back within 10 seconds. The answer may have arrived all the same | "We do not know if your answer arrived" |
| "Your bike will be ready on Thursday" | The day is what a mechanic entered, perhaps days ago | The day, and when somebody last looked at the ticket |
| "We will call you" for a ticket without a day | No rule says so, and the page knows no phone number | "We will know the day when the part is here" |

The first one contradicts the state `error`, which says "did not arrive". That went back as a proposal for the `SCR` node.

## What stayed open

**Question to the owner:** if a customer sends the answer twice, which one counts? "The one that arrives last counts" would have been a good
sentence, but it is a rule of the shop and nobody has set it. So it is neither on the screen nor under `assumptions`.

## Why it translates

"Last looked at: {when}" was "A mechanic looked at it {when}" before. In German the date would stand in the middle, in Arabic the
mechanic would need a gender. "Ready" has 5 of 15 characters, because the German "Abholbereit" has 11.

`"error.answer.title": { "text": "Oops, our chain came off!" }` would be bad: it is about money, and it does not say what happened.
