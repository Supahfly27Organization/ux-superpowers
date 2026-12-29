# Example: two screens of a bike repair shop

The blueprint names the screens "Repair", where customers see whether their bike is ready, and "Ticket", where mechanics write what they do.
The brief says: customers come from a link on their paper ticket, nearly all of them on a phone. Mechanics have a tablet at the bench and one
computer at the counter. The server takes one answer about a price, and none once the work has started. The shop has a look that
stays, so `responsive` also says where things stand.

## `screens.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    { "id": "REQ-state-aaaa", "kind": "REQ", "title": "A customer can see the state of a repair", "deps": [] },
    { "id": "REQ-extra-aaaa", "kind": "REQ", "title": "A customer can agree to an extra cost", "deps": [] },
    { "id": "REQ-work-aaaa", "kind": "REQ", "title": "A mechanic writes down the work on a bike", "deps": [] },
    {
      "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": ["REQ-state-aaaa", "REQ-extra-aaaa"],
      "priority": "must", "roles": ["customer"],
      "states": {
        "default": "When can I fetch my bike? Always in sight: the day in large letters, the reason for the wait, and when the ticket was last touched. A question of the shop about the price comes first. What was done so far waits behind a press",
        "loading": "The number and the word Looking. As in every state, the phone number of the shop stands below",
        "empty": "No number typed yet: one field, and where the number is on the ticket",
        "error": "There is no ticket with this number, and the number stays in the field. An answer about the price that did not arrive: the question again, and that it has to be sent again",
        "success": "Ready: until when to come today, and the price. After a yes to the price: thanks, and the day. After a reload the answer stands there, not the question",
        "disabled": "The answer about the price cannot be changed once the mechanic has started. A sentence says so",
        "permission-denied": { "notApplicable": "Whoever has the number may see the repair. There are no accounts" },
        "offline": "The last answer with its time, and that it may be out of date",
        "partial-data": "No day known yet: says what the bike waits for, and that the shop will know more after that",
        "destructive-action": "A no ends the extra work. It can be changed until the mechanic starts, so there is no extra question"
      },
      "behavior": {
        "focus": "After the number was sent: on the heading with the answer. No such ticket: back in the field, with the number selected. After a yes or a no: on the sentence that repeats the answer, because both buttons are gone",
        "keyboard": { "notApplicable": "One field, two buttons and links, which the browser handles" },
        "feedback": "The pressed button says Sending and takes no second press. The result replaces the question and stays. It is announced, also when the answer has not arrived",
        "undo": "Yes and no can both be changed until the mechanic starts, so neither is asked twice. The line below says so and holds the link Change the answer",
        "responsive": {
          "narrow": "Nearly everybody, at the bus stop or in front of the shop. Question about the price, day, reason, phone number, in this order, all on the first screen. What was done so far waits behind a press",
          "medium": "One column in the middle, as wide as a sentence can be read: one bike and one answer, so nothing to compare. What was done so far stands open below, because there is room",
          "wide": "Hardly anybody. The answer stays a column of the same width. Beside it, open instead of behind a press: what was done so far, line by line, because a customer at a desk is often about to call"
        }
      }
    },
    {
      "id": "SCR-ticket-aaaa", "kind": "SCR", "title": "Ticket", "deps": ["REQ-work-aaaa"], "priority": "must", "roles": ["mechanic"],
      "behavior": {
        "focus": "A line of work that was added: in the empty line below it. A line taken out: on the line that moves up, or on Add if it was the last. The undo note never takes the focus",
        "keyboard": "Enter in the last line adds the next one. Escape in a line gives back its old text. The order of the lines can be changed by dragging, and with Up and Down in the menu of a line",
        "feedback": "Each line is saved when it is left, and says Saved beside itself for a moment. Without an answer it says Not saved yet and tries again by itself. Nothing is announced but failures, or a screen reader would talk all day",
        "undo": "Taking out a line happens at once, with Undo for as long as the ticket is open: the server keeps old lines. Sending the question about the price to the customer cannot be taken back, so a dialog shows the text of the message first, with the button Send to the customer",
        "responsive": {
          "narrow": "On the way to the store room: what is still to be done, with large boxes to tick. Bike, customer and messages wait behind a press",
          "medium": "The tablet at the bench, the usual place. Work on the left, on the right the parts that it needs with their shelf, so that nobody goes to the store room twice. About ten lines of work without scrolling",
          "wide": "The counter, with the customer standing there. A third column shows the messages and earlier repairs of this bike, because that is what customers ask about"
        }
      }
    }
  ]
}
```

The `REQ` nodes are shown only to make the example complete, and the states of "Ticket" are left out here. In a real file it has all ten.

`"disabled": { "notApplicable": "Not needed" }` would hide the case in which the mechanic was faster than the customer.

## In the answer

- **Assumed:** a customer may change the answer until the work starts. The owner can confirm it.
- **Question:** may a mechanic change a line that a colleague wrote? Until that is known, the undo holds only for one's own lines.
