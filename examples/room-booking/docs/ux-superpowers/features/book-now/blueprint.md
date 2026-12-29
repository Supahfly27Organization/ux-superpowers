# Book a room now

## Way through

1. A colleague stands in front of the rooms and opens the app on the phone.
2. They see at once which rooms are free for 30 minutes. If they need 60, they choose it and the list changes.
3. They book one room with one press.
4. They read which room is theirs and until when, and go in.

It goes wrong in these ways:

- **Somebody was faster.** The app says that the room is not theirs and shows what is free now. They continue at step 3.
- **No room is free.** The app says so. For 60 minutes, it offers the rooms that are free for 30. Otherwise they can check again.
- **No answer to the booking.** The app does not guess. It looks up the free rooms and says what is certain:
  - The room is still free 10 seconds after the press: it was not booked, and they can try again. Not earlier, however fast the
    failure came: the request may have arrived, and the server may still be at work.
  - The room is taken: perhaps by them, perhaps by somebody else. They look it up where they cancel bookings today.
  - Still no connection: the app says that it does not know, and checks when they ask or when the connection is back.
  - If they try the same room again and the server says "taken", that may be their own first try. The app says that too.
- **They cancel in Outlook,** as the confirmation tells them to, or somebody else does it there. When they come back to the app, it
  asks the server. If the server lists their room as free, the app says that the room is no longer booked for them, and the room is in
  the list again. They continue at step 2.

## Screens

| Screen | Question | Requirements | Roles | Priority | Needs first |
|---|---|---|---|---|---|
| Book a room now | Which room is mine, and until when? | All in scope | Colleague | must | The two requests of the server |

One screen, as asked. The confirmation takes the place of the list, because after a booking the list only invites to book twice.

## Roles

Everyone is equal. The company network identifies the person, and the app shows no names.

## Data

| What | From | May be old |
|---|---|---|
| Free rooms | `GET /rooms/free?minutes=` with 30 or 60 | The list says at what time it was true. It is loaded again when the minutes change, on "Check again", and when somebody returns to the app after more than a minute |
| Rooms for 30 minutes when none is free for 60 | The same request with 30 | The same |
| Booking | `POST /bookings`: end time and room are those in the answer | Yes, because it can be cancelled in Outlook. The app asks again when somebody returns to it, after a reload, and with each list |
| If the booking still exists | `GET /rooms/free?minutes=30`. The room of a booking that runs is not free. If it is in the list, the booking is gone | Only a list counts that was asked for after the server had confirmed the booking. An earlier one proves nothing |

The list does not change by itself while somebody looks at it, so that no room moves under the finger. If a room is gone by then, the
server says so.

## Wireframes

The list:

```text
Book a room now

For   [ 30 minutes ]   [  60 minutes  ]
        chosen

Free at 14:10              Check again

FLOOR 1
Alder            4 seats
free until 15:30              [ Book ]

FLOOR 2
Birch            6 seats
free until 15:00              [ Book ]

Maple           12 seats
free until 18:00              [ Book ]
```

While booking, "Book" of this room says "Booking" and the others cannot be pressed.

Booked:

```text
BOOKED

BIRCH
Floor 2

UNTIL 14:40

Wrong room? Cancel it in your calendar.

[ Back to the free rooms ]
```

Cancelled in Outlook, then back in the app. The sentence stands where "Birch is yours until 14:40" was, until the next press:

```text
Book a room now

Birch is no longer booked for you. It is free again.

For   [ 30 minutes ]   [  60 minutes  ]

Free now, checked at 14:14     Check again

FLOOR 2
Birch            6 seats
free until 15:00              [ Book ]
```

The hardest state: somebody was faster, and nothing else is free for as long as they need:

```text
Book a room now

BIRCH WAS JUST TAKEN
Somebody else was faster. You have no room yet.

No other room is free for 60 minutes.
2 rooms are free for 30.

[ Show rooms for 30 minutes ]

Checked at 14:11           Check again
```

If other rooms are free, they stand here instead, as in the list. If nothing is free for 30 minutes either, only "Check again" stays:
the server does not say when the next room will be free.

No certain answer:

```text
WE DO NOT KNOW IF BIRCH IS YOURS
The server did not answer.

Birch is taken now, perhaps by you.
Look in your calendar before you go in
or book another room.

[ Back to the free rooms ]
```

If the room is still free, it was not booked:

```text
BIRCH WAS NOT BOOKED
The server did not answer, and the room is still free.

Birch            6 seats
free until 15:00              [ Try again ]

Other free rooms follow, as in the list.
```

Outside the company network. The same form serves when there is no connection or the rooms cannot be loaded, with the words for it:

```text
THE SERVER DOES NOT KNOW THIS PHONE
Nothing was booked.
Connect to the company Wi-Fi, then try again.

[ Try again ]
```

## Settled since the brief

People can cancel a booking the way they do today. So cancelling stays out of the first version, and one press books without another
question.

## Open

| Question | Assumed | Who |
|---|---|---|
| Birch is cancelled in Outlook, and at once somebody else books it, or its next meeting starts within 30 minutes. Then the server does not list it as free, and the app goes on saying "Birch is yours until 14:40". Could the server tell which bookings a person has? | Not in the first version. The two requests cannot tell this case from a booking that still runs | Backend colleague |
| Does a list that is asked for after the confirmation always leave the room out, until the booking ends or is cancelled? | Yes. If the server needs some seconds for it, the app could say too early that a booking is gone | Backend colleague |
| Can a booking still go through more than 10 seconds after the request? | No. If it can, "was not booked" can still be said too early | Backend colleague |
| What do people call the place where they see and cancel their bookings today? The screen has to name it | "your calendar" | You |
| Does a booking made with this app show up there? | Yes, at once | Backend colleague |
| How many rooms are there at most? | About 15 on a few floors, so a list by floor is enough without a search | You |
| Could the server say when the next room will be free? | Not in the first version. It would help most when nothing is free | Backend colleague |
