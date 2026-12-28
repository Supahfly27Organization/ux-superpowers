# Example: is my bike ready?

A repair shop for bicycles already has a website. The owner asks: "People keep calling to ask if their bike is ready. Can they
look it up?" This is a `feature`, so the brief and the requirements are written in one go.

The owner answered two questions: the shop sends no text messages today, and the logo and the dark green of the shop stay.

## `brief.md`

> # Repair status
>
> ## Problem
>
> A customer who has left a bike at the shop does not know when it is ready. They call, and a mechanic puts the tools down to
> answer. The owner says that this happens "all day". Nobody has counted the calls.
>
> ## Goal
>
> A customer knows whether to come to the shop today without talking to anybody.
>
> ## People and situation
>
> - **Customer:** on the way home or at work, phone in one hand, looks for ten seconds. Has a paper ticket with a number.
> - **Mechanic:** has greasy hands and little time. Already moves tickets between the columns of a list on a computer.
>
> ## Platforms
>
> The website on a phone comes first, then on a computer. Touch and keyboard. German and English.
>
> ## Success
>
> | Measure | How | Target | By |
> |---|---|---|---|
> | Calls about the state of a repair | A tally sheet at the phone, two weeks before and two weeks after | Half as many (proposed) | Eight weeks after the start |
> | Customers who come although the bike is not ready | A mark on the ticket | None in a week (proposed) | The same |
>
> ## Scope
>
> **First version:** look up one repair by ticket number, see its state and the day it should be ready, agree to an extra cost.
>
> **Later:** messages to the phone, because the shop has no service for it. Payment, because it needs a contract with a provider.
>
> ## Character
>
> Like the mechanic who looks up, nods and says "Thursday". Short, certain, a little dry. Never like a parcel service that sends
> cheerful updates and no answer. The dark green and the logo of the shop stay.
>
> ## Risks
>
> - Mechanics forget to move the ticket, so the page is wrong and people call again. First sign: a customer at the counter whose
>   bike is "ready" on the page only.
> - People lose the paper ticket. First sign: calls that ask for the number.
>
> ## Assumptions
>
> | Assumption | If it is wrong | Who can confirm |
> |---|---|---|
> | The list of the mechanics can be read by the website | The mechanics would enter everything twice: the project stops | The owner |
> | A ticket number is enough to see a repair | The page needs a second question, such as the last name | The owner |
> | Most customers look on a phone | The order of the platforms changes, not the scope | The visitor count of the website |

Why it is good: the target is marked as proposed, the "all day" is a quote with its speaker, and the Character part can be drawn.

## `requirements.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    {
      "id": "REQ-state-aaaa", "kind": "REQ", "title": "A customer can see the state of a repair", "deps": [], "priority": "must",
      "text": "With the ticket number, a customer learns whether the bike is ready, and if not, on which day it should be."
    },
    {
      "id": "REQ-extra-aaaa", "kind": "REQ", "title": "A customer can agree to an extra cost", "deps": [], "priority": "must",
      "text": "When a repair costs more than agreed, the customer learns the reason and the new price, and can agree or refuse."
    },
    {
      "id": "REQ-message-aaaa", "kind": "REQ", "title": "A customer gets a message when the bike is ready", "deps": [],
      "outOfScope": true
    },
    {
      "id": "US-state-aaaa", "kind": "US", "title": "Know before I leave work", "deps": ["REQ-state-aaaa"],
      "text": "As a customer I want to know if my bike is ready before I leave work, so that I do not go to the shop for nothing."
    }
  ]
}
```

`"The customer sees a green badge"` would be a bad requirement: it names a solution, and nobody can ask whether it is needed.
