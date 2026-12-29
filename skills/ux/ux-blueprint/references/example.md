# Example: is my bike ready?

The brief: a customer of a repair shop wants to know whether to come today. Requirements in scope: see the state of a repair, and
agree to an extra cost. The website exists, with a header and a contact page.

## `blueprint.md`

> # Repair status
>
> ## Way through
>
> 1. The customer has a paper ticket with a number and opens the link that is printed on it.
> 2. They type the number and read one answer: ready, or the day.
> 3. If the shop has a question about the price, that question comes before the answer. They agree or refuse.
> 4. They come to the shop, or go home.
>
> It goes wrong when the number is mistyped, or when a mechanic has not touched the ticket for days. Both end at the phone number.
>
> ## Screens
>
> | Screen | Question | Requirements | Roles | Priority | Needs first |
> |---|---|---|---|---|---|
> | Repair | Can I come today? | See the state, agree to an extra cost | Customer | must | Reading access to the list of the mechanics |
>
> One screen, not two: the number stays in the address, so a customer who comes back sees the answer at once. A page of its own
> for the extra cost would be missed.
>
> ## Roles
>
> Everyone with the number sees the same. The page shows no name and no address, because a number can be guessed.
>
> ## Data
>
> | What | From | May be old |
> |---|---|---|
> | State, day, price | The list of the mechanics | One minute. The page says when the ticket was last touched |
>
> ## Wireframes
>
> ```text
> [Shop]                          Contact
>
> Ticket 4127
> Blue city bike, brakes
>
> THURSDAY
> from 4 pm
>
> We are waiting for the brake pads.
> Last looked at today, 9:20.
>
> Something wrong? 030 5550 142, today until 6 pm
> ```
>
> The hardest state, a question from the shop:
>
> ```text
> Ticket 4127
>
> WE NEED YOUR OK
> The chain is worn too. A new one costs 28 EUR more, 73 EUR in total.
>
> [ Yes, replace it ]   [ No, only the brakes ]
>
> With a yes until 2 pm the bike is ready on Thursday.
> Until you answer, it waits.
> ```
>
> ## Open
>
> - May a customer change the answer afterwards? Assumed: yes, until the mechanic starts. The owner can confirm it.

## `screens.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    { "id": "REQ-state-aaaa", "kind": "REQ", "title": "A customer can see the state of a repair", "deps": [] },
    { "id": "REQ-extra-aaaa", "kind": "REQ", "title": "A customer can agree to an extra cost", "deps": [] },
    {
      "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": ["REQ-state-aaaa", "REQ-extra-aaaa"],
      "priority": "must", "roles": ["customer"],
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
    }
  ]
}
```

The two `REQ` nodes are shown only to make the example complete. They stay in `requirements.json`.

`"disabled": { "notApplicable": "Not needed" }` would hide the case in which the mechanic was faster than the customer.
