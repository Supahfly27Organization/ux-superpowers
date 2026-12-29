## Decided, do not reopen

- One screen on every window, with one markup. The phone is the plain CSS, a wider window comes after it (CMP-frame-6twu, `project/frontend-architecture.md`)
- The look, all sizes and all texts (PROTO-book-lbh2, COPY-book-ql2i)
- The phone stays as it was signed. New there are only the sentences that were not true, the line about a room that may be theirs, and one column of
  rooms on its side (REQ-phone-ckum)
- One press books, without another question. Cancelling happens in Outlook
- A booking is never sent again without a press (AC-unanswered-a7np)
- The app says "Booked" only after a 201 (AC-book-ac3l, AC-maybe-5xbg)
- An answer 401 or 403 to a booking is no "no" (AC-expired-yz6m)
- "Yours until" stays on the open sign, although it can become wrong when somebody else gets a cancelled room at once. The person kept it on 2026-12-29
- Nothing says how to keep a room for longer. The person left it out on 2026-12-29 (FND-book-a-room-psuh)

## When a plate above the list goes

| What stands there | Goes with |
|---|---|
| Every plate | The next press on anything that loads a list, books or opens a sign. "No connection" cannot be pressed away |
| "Birch was already taken", "Birch was not booked" | Also when that booking would have ended by now, at the next list |
| "Birch was not booked", because the room was still free | Also when a list that nobody asked for does not have Birch any more, although it should still have been free for the chosen minutes. Then "Birch was already taken, perhaps by you" takes its place. If its next meeting is only nearer now, the plate stays, without the button (AC-near-w7kd) |
| "The connection is back." | Also when the person returns after more than a minute |
| Every plate but "No connection" | Also when the connection goes, or when the server answers a list with 401 or 403: then the app says that instead |

## Open for the build

- The app chooses the minutes again after "Back to the free rooms" and "Try again" as they were. The prototype goes back to 30, because it is only a sketch
- The time limits: 10 seconds for each request, 5 for the fresh list after a 409. The app looks again every 10 seconds as long as an open question or "No
  connection" stands there. Nobody at the server has confirmed that a booking is through after 10 seconds
- When the connection comes back but the server sends no list after four tries, "The free rooms could not be loaded" takes the place of "No connection", because
  that would not be true any more. This is the only list that nobody asked for whose failure is said
- `sessionStorage` can be blocked in a browser. Then the app works, but forgets everything with a reload

## Questions

| Question | Who | Waits for it |
|---|---|---|
| Is `openapi.json` right? The questions stand in its description | Backend colleague | The use with the real server. The app can be built and tested without it |
| What does the real sign-in page do: does it come back to the app in the same tab? If it opens another one, the app there knows nothing of the booking | Backend colleague | The use with the real server |
| Does a booking show up in Outlook at once? | Backend colleague, the person asks | The start of the app: it sends people to Outlook whenever a booking is not certain |

## Test data

It is Monday, 11 January 2027, 14:10 in Berlin, on a phone with 390 x 664 pixels. A `given` says only what differs.

| Room | id | Floor | Seats | Free until |
|---|---|---|---|---|
| Alder | r-101 | 1 | 4 | 15:30 |
| Hazel | r-102 | 1 | 2 | 14:45 |
| Horse Chestnut | r-103 | 1 | 10 | 16:00 |
| Birch | r-204 | 2 | 6 | 15:00 |
| Maple | r-205 | 2 | 12 | 18:00 |
| Elm | r-301 | 3 | 4 | 14:50 |
| Weeping Willow | r-302 | 3 | 8 | 17:00 |

For 60 minutes the server gives Alder, Horse Chestnut, Maple and Weeping Willow. A booking starts at 14:10 and ends 30 or 60 minutes later.

**Twelve rooms** are these seven and:

| Room | id | Floor | Seats | Free until |
|---|---|---|---|---|
| Juniper | r-104 | 1 | 6 | 17:30 |
| Rowan | r-206 | 2 | 4 | 14:55 |
| Sycamore | r-207 | 2 | 8 | 15:15 |
| Larch | r-303 | 3 | 16 | 19:00 |
| Spruce | r-304 | 3 | 2 | 16:30 |

## Tests

The browser tests in `e2e/` that prove a criterion have its ID as a tag, such as `@AC-free-quzj`. The others are about what happens in between, about each
state of the screen and about the stand-in for the server. They have no tag.
