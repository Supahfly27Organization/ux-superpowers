# Handoff: Book a room now

## Decided, do not reopen

- One screen. After a booking the confirmation takes the place of the list (SCR-book-cdfa)
- The look, all sizes and all texts (PROTO-book-wrou, COPY-book-m77h)
- One press books, without another question. Cancelling happens in Outlook
- A booking is never sent again without a press (AC-unanswered-l442)
- The app says "Booked" only after a 201 (AC-book-jipr, AC-maybe-as5r)
- Technology, folders and tests: `project/frontend-architecture.md`

**Small findings are settled in the build.** The person agreed to the first seven with "Yes, settle those seven while building", and to
the rest with "Fine, also Back to Maple". They are part of the approved result. **Where the prototype or the texts in `design.json`
differ from this table, the table counts:**

| Finding | In the app |
|---|---|
| FND-book-now-j6fr | When the connection is back, the closed plate stays in its place and says "The connection is back." until the next press |
| FND-book-now-oqsq | Without an end time, the sign says "Yours for 30 min from 14:10", and the line above the list "Birch is yours for 30 minutes from 14:10" |
| FND-book-now-cotd | Browser zoom doubles the name and the time on the sign |
| FND-book-now-wsfp | "Your booking of Birch has ended." goes with any press |
| FND-book-now-6my3 | On narrow phones, "Check again" stays with the time |
| FND-book-now-xmru | Each line above the list has its room in its name for a screen reader |
| FND-book-now-3snn | The large text sizes have names in `src/styles/tokens.css` |
| FND-book-now-umoj, FND-book-now-kyam | The sign is smaller than in the prototype: at most 104 pixels, and on a tablet the name stands beside the time |
| FND-book-now-zunh | "Show" is paler while it is off |
| FND-book-now-l6ho | While it is not clear if Maple is theirs, the button on the sign of Birch says "Back to Maple" |
| FND-book-now-w5kg | This table |

One finding waits for the next change of the design: a wrong note for translators in COPY-book-m77h (FND-book-now-utfj). "You have no
room yet." follows "Somebody else was faster." and "The server refused the booking.", and no other text.

## Open for the build

- The chosen minutes stay chosen after "Back to the free rooms" and "Try again". The prototype always goes back to 30, because it is only a sketch
- How long to wait for the fresh list after a 409, and how often to look again while the connection is gone
- How the running bookings and the booking without an answer are written into `history.state`, and when an old one is forgotten

## Questions

| Question | Who | Waits for it |
|---|---|---|
| Is `openapi.json` right? The five questions stand in its description | Backend colleague | The use with the real server. The app can be built and tested without it |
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
