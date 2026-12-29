# Book a room now, on every window

A redesign of the screen of `book-now`. What was signed there still holds, unless this page says something else.

## Problem

1. On a laptop, and nearly as much on a tablet, the screen looks like a phone screen that somebody pulled wide. The rooms stand in the
   upper left, half of the window is empty, and nothing can be seen there that a phone does not show too. Who wants to know which room is free
   longest, or which one is large enough, has to read seven lines in three columns and remember them.
2. The screen says things that are not true. A colleague has collected four:

   | Said | True was |
   |---|---|
   | "Nothing was booked", after an unclear booking, when the sign-in had expired | The room was booked, and stood in Outlook |
   | "It is free again", about a cancelled room | Somebody else had already taken it |
   | "Maple was just taken" | That was half an hour ago |
   | Several promises in `handoff.md` | The app does something else |

   Who believes the first one books a second room, or walks out of a room that is theirs.

## Goal

Whoever has a wide window sees at one glance which room suits them best, and no sentence on any window says more than the app knows.

## People and situation

**Colleague who needs a room now.** The same person as before, in three situations:

- **In the corridor, phone in one hand.** As before: seconds, one hand, any free room.
- **At the desk, laptop, mouse and keyboard.** Outlook is often open beside it. Has a minute, and chooses: for how many people, on which floor,
  and how long can we stay if it takes longer? The window can stay open for hours.
- **With a tablet,** in the hand or on a table, touch. Between the two: shows the rooms to others who stand around.

## Platforms

1. Phone, held upright in one hand. Comes first, is signed, and stays as it is.
2. Laptop, from about 1024 pixels.
3. Tablet, from about 740 pixels, upright. On its side it is as wide as a small laptop.

English only.

## What stays

- **The phone,** pixel by pixel. Only sentences that are not true change there, with two exceptions that the person decided on 2026-12-29. On its
  side, floor 3 stood under floor 1, and floor 2 beside them: there the rooms now stand in one column, floor below floor. And after an unclear
  booking, "Birch may be yours. Look in Outlook." stays above the list.
- The colors, both typefaces, and the idea of the door sign: the plate that slides and uncovers the green.
- One press books. The same actions in the same order on every window.

## Success

| Measure | How | Target | By |
|---|---|---|---|
| Rooms that can be compared at once | Count the rooms on the first screen of a laptop with 1280 x 800 pixels | All of about 12 | Before the start |
| The phone did not change | Compare a picture of each state at 320, 360 and 390 pixels with the one from before | No difference except in corrected sentences. On its side, the rooms too, and the new line after an unclear booking | Before the start |
| Sentences that are not true | Go through all sentences: how does the app know, and can it change while the sentence stands there? | None | Before the start |
| People at a laptop who find the room that is free longest | Ask five people: "Which one would you take for eight people and an open end?" | 5 of 5 within ten seconds (proposed) | Four weeks after the start (proposed) |

## Scope

**This version:** an arrangement of its own for a tablet and for a laptop, in every state. True sentences on all windows. A handoff that promises
what the app does.

**Later,** as before: cancel or extend a booking, book for a later time, other languages.

**Not here:** the list still does not change by itself while somebody looks at it. It says at what time it was true.

## Character

As before: like the colleague at the front desk who looks up and says "Birch, second floor, yours until 3". Room and time first, no small talk.
Certain when it is certain, and **plain about it when it is not**. Never like a calendar with grids and forms, also not on a laptop.

## Risks

- **The wide window turns into a calendar.** First sign: people look for a way to book for later.
- **The two arrangements drift apart,** and a state is forgotten in one of them. First sign: an action that only one window has.
- **A sentence becomes so careful that nobody understands it.** First sign: somebody asks what it means.

## How the sign-in works

Answered on 2026-12-29 by the person who asked for the app: the sign-in can expire. Then people load the page again and sign in again. On a phone
the reason can also be the Wi-Fi. The server may have booked before that, and nobody can promise that it did not. So the app never says "nothing
was booked" when the server does not let somebody in, and what it knows of a booking has to survive the sign-in.

## Assumptions

| Assumption | If it is wrong | Who can confirm |
|---|---|---|
| There are about 12 rooms on three floors (said when `book-now` was signed) | With more than about 14, a laptop has to scroll | You |
| Nobody plans for more than four hours from now, so a room that is free longer needs no longer strip | The strip needs another scale | You |
| No booking goes through later than 10 seconds after the press | "Was not booked" can be wrong | Backend colleague |
| The server cannot tell which bookings a person has | It could, and then "perhaps yours" would never be needed | Backend colleague |
