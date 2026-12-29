# Handoff: Book a room now

## Decided, do not reopen

- One screen. After a booking the confirmation takes the place of the list (SCR-book-cdfa)
- The look, all sizes and all texts (PROTO-book-wrou, COPY-book-m77h)
- One press books, without another question. Cancelling happens in Outlook
- A booking is never sent again without a press (AC-unanswered-l442)
- The app says "Booked" only after a 201 (AC-book-jipr, AC-maybe-as5r)
- "Was not booked" is said 10 seconds after the press at the earliest (AC-early-pdkz)
- A booking is gone when a list that was asked for after its confirmation holds its room (AC-gone-r2dm, AC-proof-3lnm)
- Technology, folders and tests: `project/frontend-architecture.md`

**The app differs from the prototype in one point,** and the person who asked for the app agreed to it ("The smaller sign is fine"): the
sign is smaller, at most 104 pixels, so that browser zoom can double the name and the time on it, and on a tablet the name stands beside
the time (FND-book-now-umoj, FND-book-now-kyam, FND-book-now-cotd). Everything else that was settled in the build before is in the
prototype and in the texts now.

**These small findings are settled in the build.** They stay open until the design shows them:

| Finding | In the app |
|---|---|
| FND-book-now-h6bh | A cancelled room comes back with a normal reload of the list, so that no row moves under a finger |
| FND-book-now-7v2k | Without a connection, the space of "Check again" stays free. With text twice as large the line of the time still grows by one line |
| FND-book-now-cwqy | With large text, the floor and "from 14:10" are never larger than the smallest name on the sign |
| FND-book-now-iwrt | After "Birch is no longer booked for you. It is free again." the number of free rooms is said, also above a plate |
| "30 min" on the sign | On a phone it is larger than in the prototype, so that browser zoom can double it |
| "30 minutes" and "60 minutes" | With large text in a wide typeface, the label breaks |

**A plate above the list goes with a press, and not by itself,** also when the list is loaded again because somebody returns to the app
or a booking was cancelled. It goes without a press only when it is not true any more: the room of "was just taken" is free again, the
room of "is still free" is not, or the booking would have ended by now.

## Open for the build

- The chosen minutes stay chosen after "Back to the free rooms" and "Try again". The prototype always goes back to 30, because it is only a sketch
- How long to wait for the fresh list after a 409, and how often to look again while the connection is gone
- How the running bookings and the booking without an answer are written into `history.state`, and when an old one is forgotten

## Questions

| Question | Who | Waits for it |
|---|---|---|
| Is `openapi.json` right? The eight questions stand in its description | Backend colleague | The use with the real server. The app can be built and tested without it |
| Does a booking show up in Outlook at once? | Backend colleague, the person asks | The start of the app: three texts send people to Outlook |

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

## Tests

Each browser test in `e2e/` has the ID of its criterion as a tag, such as `@AC-free-6mfi`.
