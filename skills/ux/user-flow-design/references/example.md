# Example: answer a question about the price

A bike repair shop finds that a chain has to be replaced and asks the customer: 28 EUR more, yes or no? The brief says: the answer
counts until the mechanic starts, the shop sends a text message with a link, and the server takes one answer at a time.

## `flows.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    { "id": "REQ-extra-aaaa", "kind": "REQ", "title": "A customer can agree to an extra cost", "deps": [] },
    { "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": ["REQ-extra-aaaa"] },
    {
      "id": "FLOW-extra-aaaa", "kind": "FLOW", "title": "Answer a question about the price", "deps": ["REQ-extra-aaaa"],
      "steps": [
        { "id": "message", "kind": "start", "text": "Opens the link in the text message", "next": ["load"] },
        { "id": "ticket", "kind": "start", "text": "Types the number of the paper ticket", "screen": "SCR-repair-aaaa", "next": ["load"] },
        { "id": "load", "kind": "action", "text": "The page gets the repair", "screen": "SCR-repair-aaaa", "next": ["asked", "agreed", "declined", "started", "unknown", "unloaded"] },
        { "id": "unknown", "kind": "failure", "text": "No repair has this number, or the link is not complete. The number on the paper ticket helps", "screen": "SCR-repair-aaaa", "next": ["ticket"] },
        { "id": "unloaded", "kind": "failure", "text": "The repair cannot be shown now. Nothing was answered, and the question stays", "screen": "SCR-repair-aaaa", "next": ["load"] },
        { "id": "asked", "kind": "action", "text": "Reads the question: 28 EUR more for a new chain, 73 EUR in total", "screen": "SCR-repair-aaaa", "next": ["answer"] },
        { "id": "answer", "kind": "decision", "text": "Replace the chain too?", "screen": "SCR-repair-aaaa", "next": ["yes", "no", "later"] },
        { "id": "yes", "kind": "action", "text": "Yes: the answer is sent", "screen": "SCR-repair-aaaa", "next": ["agreed", "unsent", "unanswered", "started"] },
        { "id": "no", "kind": "action", "text": "No: the answer is sent", "screen": "SCR-repair-aaaa", "next": ["declined", "unsent", "unanswered", "started"] },
        { "id": "later", "kind": "end", "text": "Not now: closes the page. The question stays, and the shop calls before it starts", "next": [] },
        { "id": "unsent", "kind": "failure", "text": "No connection, so nothing was sent. The question stays as it was", "screen": "SCR-repair-aaaa", "next": ["answer"] },
        { "id": "unanswered", "kind": "failure", "text": "Sent, but no reply: nobody knows yet whether the answer counts", "screen": "SCR-repair-aaaa", "next": ["look"] },
        { "id": "look", "kind": "action", "text": "Presses Check: the page reads the ticket again", "screen": "SCR-repair-aaaa", "next": ["agreed", "declined", "asked", "started", "unchecked"] },
        { "id": "unchecked", "kind": "failure", "text": "Could not check. It is still unknown whether the answer counts", "screen": "SCR-repair-aaaa", "next": ["look"] },
        { "id": "started", "kind": "action", "text": "Reads that the mechanic has started, what is being done, and that no answer is taken any more", "screen": "SCR-repair-aaaa", "next": ["call", "done"] },
        { "id": "call", "kind": "end", "text": "Calls the shop, whose number stands below", "screen": "SCR-repair-aaaa", "next": [] },
        { "id": "agreed", "kind": "end", "text": "Reads that the chain is replaced too, 73 EUR in total", "screen": "SCR-repair-aaaa", "next": [] },
        { "id": "declined", "kind": "action", "text": "Reads that only the brakes are done, 45 EUR", "screen": "SCR-repair-aaaa", "next": ["asked", "done"] },
        { "id": "done", "kind": "end", "text": "Closes the page", "next": [] }
      ]
    }
  ]
}
```

The first two nodes are shown only to make the example complete.

`started` is no `failure`: nothing went wrong that the person could put right, the mechanic was faster. It is another way, with an end of
its own.

`unchecked` does not lead to `unsent`: the check failed, but the answer may have arrived. "Nothing was sent" would be false there, and the
person would send again.

## In the answer

- **Gap in the states of Repair:** `error` says "Your answer has not arrived". That is true for `unsent`, not for `unanswered` and
  `unchecked`. Proposal: "We do not know whether your answer has arrived. Check."
- **Question:** may a customer turn a yes into a no before the mechanic starts? Assumed: only by phone, because the part may be ordered.
- **Not in the flow:** that two quick presses send one answer. That is a criterion for the handoff.
