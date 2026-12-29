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
> Everyone with the number sees the same, nearly always on a phone. The page shows no name and no address, because a number can be guessed.
>
> ## Data
>
> | What | From | May be old | How much |
> |---|---|---|---|
> | State, day, price | The list of the mechanics | One minute. The page says when the ticket was last touched | One bike, two to eight lines of work |
>
> ## Open
>
> - May a customer change the answer afterwards? Assumed: yes, until the mechanic starts. The owner can confirm it. It moves nothing on the
>   screen.

## `screens.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    { "id": "REQ-state-aaaa", "kind": "REQ", "title": "A customer can see the state of a repair", "deps": [] },
    { "id": "REQ-extra-aaaa", "kind": "REQ", "title": "A customer can agree to an extra cost", "deps": [] },
    {
      "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": ["REQ-state-aaaa", "REQ-extra-aaaa"],
      "priority": "must", "roles": ["customer"]
    }
  ]
}
```

The two `REQ` nodes are shown only to make the example complete. They stay in `requirements.json`.

What the screen shows in its ten states, and how it behaves, follows in the
[example of interaction-design](../../interaction-design/references/example.md), its picture in the
[example of wireframe-design](../../wireframe-design/references/example.md).
