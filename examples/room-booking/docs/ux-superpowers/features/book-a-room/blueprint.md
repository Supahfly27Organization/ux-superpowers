# Book a room now, on every window

## Way through

As in `book-now`, on every window: open the app, see what is free, choose 30 or 60 minutes, book with one press, read which room and until when.
What changes:

- **On a wide window** people compare before they press. Everything that they compare stands there at once.
- **When the server does not let the person in,** because the sign-in has expired or the phone is not in the company Wi-Fi: the app offers to load the
  page again, which leads to the sign-in. It never says that nothing was booked. If a booking has no certain answer, it names the room: it may be
  theirs, and they look in Outlook first. After the sign-in the app still knows what is booked and what is uncertain.
- **When somebody leaves an open question,** a line stays above the rooms, on every window: "Birch may be yours. Look in Outlook." It goes when the
  booking would be over, or when a list shows Birch as free.
- **When a room that "was not booked" turns out to be taken** at the next look: the app says that it is perhaps theirs. Before, the sentence went
  without a word.
- **When a list is loaded that nobody asked for, and that fails:** the old list stays with its time, and so does what stands above it.

## Screens

| Screen | Question | Requirements | Roles | Priority | Needs first |
|---|---|---|---|---|---|
| Book a room now | Which room is mine, and until when? | All in scope | Colleague | must | The two requests of the server |

Still one screen. It takes the place of the one in `book-now`, and nothing of that one is left. No page is added for the laptop: the task is the same.

## Roles

Everyone is equal. In the corridor with a phone, at the desk with a laptop, or with a tablet between others.

## Data

| What | From | How much, and may be old |
|---|---|---|
| Free rooms | `GET /rooms/free?minutes=` with 30 or 60 | Up to about 12. The list says at what time it was true. On a laptop that time can be hours ago |
| How long a room is free | `freeUntil` in the same answer, counted from the time of the list | Up to the end of the day. Can be missing |
| Rooms for 30 minutes when none is free for 60 | The same request with 30, which the app sends already | A wide window shows them, a phone their number |
| Booking | `POST /bookings` | As before |
| If the booking still exists | `GET /rooms/free?minutes=30`, as before | As before |

## Open

| Question | Assumed | Who |
|---|---|---|
| Birch is cancelled in Outlook, and at once somebody else books it. Then the app cannot notice it, because the server does not list Birch as free. So the line says "You booked Birch until 14:40", which stays true. Could the server tell which bookings a person has? | Not in this version. **"Yours until 14:40" on the open sign is the one sentence that can still be wrong.** The person kept it on 2026-12-29: it appears right after the server has said yes | Backend colleague |
| Can a booking still go through more than 10 seconds after the press? | No, as before | Backend colleague |
