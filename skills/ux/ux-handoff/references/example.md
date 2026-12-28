# Example: is my bike ready?

The design of the repair screen is approved: one new part, a tag that shows one answer in large letters, and the button of the site. The site of the shop is React with
TypeScript, and `frontend-architecture.md` says: one folder for each topic in `src/`, shared parts in `src/ui/`, the server only
through `src/api/`.

## `handoff.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    { "id": "REQ-state-aaaa", "kind": "REQ", "title": "A customer can see the state of a repair", "deps": [] },
    { "id": "REQ-extra-aaaa", "kind": "REQ", "title": "A customer can agree to an extra cost", "deps": [] },
    { "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": ["REQ-state-aaaa", "REQ-extra-aaaa"] },
    { "id": "CMP-tag-aaaa", "kind": "CMP", "title": "Repair tag with the answer", "deps": ["SCR-repair-aaaa"] },
    { "id": "CMP-button-aaaa", "kind": "CMP", "title": "Button", "deps": ["SCR-repair-aaaa"], "exists": "src/ui/Button.tsx" },
    {
      "id": "AC-day-aaaa", "kind": "AC", "title": "The day is the answer", "deps": ["REQ-state-aaaa", "SCR-repair-aaaa"],
      "given": "Ticket 4127 will be ready on Thursday from 16:00", "when": "The customer opens /repair/4127",
      "then": "The largest text is \"Thursday\", with \"from 4 pm\" below it"
    },
    {
      "id": "AC-old-aaaa", "kind": "AC", "title": "Without a connection the last answer is marked as old",
      "deps": ["REQ-state-aaaa", "SCR-repair-aaaa"],
      "given": "The answer Thursday was loaded at 9:20", "when": "The connection breaks and the customer opens the page again",
      "then": "\"Thursday\" stays, with \"as of 9:20\" and \"You have no connection. This may have changed.\""
    },
    {
      "id": "AC-yes-aaaa", "kind": "AC", "title": "A yes counts once", "deps": ["REQ-extra-aaaa", "SCR-repair-aaaa"],
      "given": "The shop asks for 28 EUR more, and the server needs two seconds", "when": "The customer presses \"Yes, replace it\" twice",
      "then": "The server gets one answer. Until it has replied, \"Sending your answer\" stands below the question, and nothing says \"Thank you.\" Then \"Thank you. We replace the chain too, 73 EUR in total.\""
    },
    {
      "id": "AC-lost-aaaa", "kind": "AC", "title": "An answer that did not arrive is not shown as given",
      "deps": ["REQ-extra-aaaa", "SCR-repair-aaaa"],
      "given": "The shop asks for 28 EUR more, and the connection breaks", "when": "The customer presses \"Yes, replace it\"",
      "then": "The question stays, with \"Your answer has not arrived. Press again.\" Nothing says \"Thank you.\""
    },
    {
      "id": "AC-no-aaaa", "kind": "AC", "title": "A no ends the extra work and can be changed", "deps": ["REQ-extra-aaaa", "SCR-repair-aaaa"],
      "given": "The shop asks for 28 EUR more", "when": "The customer presses \"No, only the brakes\"",
      "then": "\"Only the brakes, 45 EUR.\" and the button \"Change my answer\""
    },
    {
      "id": "AC-late-aaaa", "kind": "AC", "title": "The mechanic was faster", "deps": ["REQ-extra-aaaa", "SCR-repair-aaaa"],
      "given": "After a yes the customer has pressed \"Change my answer\", and the mechanic has started since",
      "when": "The customer presses \"No, only the brakes\"",
      "then": "\"Chain is on\" and \"We have started, so the answer cannot be changed any more.\" The no is not shown as accepted"
    },
    {
      "id": "API-repair-aaaa", "kind": "API", "title": "Read a repair", "deps": ["REQ-state-aaaa"], "assumed": true,
      "request": "GET /repairs/{ticket}", "response": "state, day, reason, touchedAt, question or null",
      "failures": { "404": "error", "no answer": "loading, which has the phone number of the shop, as every state", "no connection": "offline" }
    },
    {
      "id": "API-answer-aaaa", "kind": "API", "title": "Answer the question about the price", "deps": ["REQ-extra-aaaa"], "assumed": true,
      "request": "PUT /repairs/{ticket}/answer with yes or no", "response": "The repair as it is now",
      "failures": { "409, work has started": "disabled", "no answer or no connection": "error, in the prototype not-sent: the question again, with \"Your answer has not arrived. Press again.\"" }
    },
    {
      "id": "PCMP-tag-aaaa", "kind": "PCMP", "title": "RepairTag", "deps": ["CMP-tag-aaaa", "API-repair-aaaa", "API-answer-aaaa"],
      "files": ["src/repairs/RepairTag.tsx", "src/repairs/RepairTag.css"], "states": ["default", "success", "error", "disabled", "partial-data", "destructive-action"],
      "uses": "CMP-button: src/ui/Button.tsx, which exists"
    },
    {
      "id": "PCMP-page-aaaa", "kind": "PCMP", "title": "RepairPage", "deps": ["CMP-tag-aaaa", "API-repair-aaaa"],
      "files": ["src/repairs/RepairPage.tsx"], "states": ["loading", "empty", "error", "offline"]
    }
  ]
}
```

The first five nodes are shown only to make the example complete. They stay in the files of the feature.
`CMP-button` has no `PCMP`: it exists and does not change.

The first version of the prototype did not say what a customer sees when the answer does not arrive. That was no question for this
handoff: the customer might think that the chain is agreed. It went back to the design, and the person signed `not-sent` with it.

A bad criterion: "The page handles slow connections well." No test can say yes or no to it.

## `handoff.md`

> # Handoff: repair status
>
> **Decided, do not reopen**
>
> - One screen, with the number in the address (SCR-repair)
> - The words and sizes on the tag, and that ready turns it white (CMP-tag, PROTO-repair)
> - An answer to the price counts until the mechanic starts (AC-late)
>
> **Open for the build**
>
> - How the last answer is kept on the phone. How often the page asks again, at most once a minute
> - The library for data, if one is needed. The architecture names none
>
> **Questions**
>
> | Question | Who | Waits for it |
> |---|---|---|
> | Is the contract with the list of the mechanics right? It is assumed | The person who runs the server | The real connection. The screen can be built with made-up answers |
>
> **Test data:** ticket 4127, a blue city bike, 45 EUR for the brakes, 73 EUR with the chain. A `given` says only what differs.
>
> **Tests:** each browser test has the ID of its criterion as a tag, such as `@AC-day-aaaa`.
