# Book a room now

## Problem

Somebody stands in front of the meeting rooms and needs one right now. They cannot tell which rooms are free, or for how long.
While they decide, somebody else can take the room. Nobody has described or measured how often this goes wrong today.

## Goal

A person in front of the rooms knows within half a minute which room is theirs, and until when.

## People and situation

**Colleague who needs a room:** stands in the corridor, phone in one hand, perhaps a laptop under the arm and others waiting.
Looks for seconds, not minutes. Knows the building, but not every room by name. Is signed in through the company network.

There is no second role: nobody manages rooms or bookings here.

## Platforms

1. Phone, held upright in one hand, touch. This comes first.
2. Laptop, with keyboard and mouse. It works there too, but is not the reason for the app.

English only.

## Success

| Measure | How | Target | By |
|---|---|---|---|
| Time from opening the app to a booked room | Server log: from a person's first request for free rooms to their booking | Under 30 seconds for half of all bookings (proposed) | Four weeks after the start (proposed) |
| People who lose a room to somebody faster and still get another one | Server log: a 201 within two minutes after a 409 of the same person | 8 of 10 (proposed) | The same |
| People who do not know if they have the room | Ask ten people right after they booked: "Which room, until when?" | 10 of 10 answer correctly (proposed) | The same |

## Scope

**First version:** see the rooms that are free now, choose 30 or 60 minutes, book one, and know which room it is and until when.
When somebody else was faster, learn that and take another room.

**Later:**

- Cancel or extend a booking: the server has no request for it.
- Book for a later time: the need is "right now".
- Other languages.

## Character

Like the colleague at the front desk who looks up and says "Birch, second floor, yours until 3". Room and time first, no greeting,
no small talk. Certain when it is certain. When a room is gone, it says so in one sentence and already points at the next one.

Never like a calendar with grids and forms, and never cheerful when somebody has just lost a room. It must never look like a
booking when there is none.

No brand colors, logo or typeface have to be followed.

## Risks

- **The list is wrong because people sit in rooms without booking.** First sign: somebody books a room and finds it occupied.
- **People book and do not come,** and nobody can release the room in the app. First sign: booked rooms that stand empty.
- **The phone is not in the company network,** for example on mobile data. Then the app cannot be used at the door. First sign:
  colleagues who say "it does not load".
- **Nobody finds the app at the moment they need it.** First sign: few bookings. A sign with a QR code next to the rooms would help.
- **The connection drops while booking,** and the person does not know if the room is theirs. First sign: two bookings by the same
  person within a minute.

## Assumptions

| Assumption | If it is wrong | Who can confirm |
|---|---|---|
| The phones of colleagues are in the company network, for example by Wi-Fi | The app needs a sign-in, or a screen at the door | You, or IT |
| The server knows from the network who books. The app sends no name | The app needs a question for the name, or a sign-in | Backend colleague |
| A booking starts at once, and its real start and end are those in the answer of the server | The end that people read is wrong | Backend colleague |
| `/rooms/free?minutes=60` lists only rooms that are free for the whole 60 minutes | People choose rooms that they cannot get | Backend colleague |
| `freeUntil` is always there, also when nothing else is booked that day | The app has to say something else for these rooms | Backend colleague |
| One office in one time zone | Times need a place, and rooms need a building | You |
| Floor, name and seats are enough to find and choose a room | The server has to send more, such as the wing | You |
| A booking made by mistake can be cancelled in the way you use today | People block rooms for each other, and cancelling moves into the first version | You |
