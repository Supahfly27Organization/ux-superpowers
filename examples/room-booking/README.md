# Example: a redesign, from what was wrong to checked code

"Book a room now" is a small app for an office. People see which meeting rooms are free, choose 30 or 60 minutes and book one with a press: in the
corridor with a phone, or at a desk with a laptop. This folder holds a whole redesign: the brief, wireframes, the design with its prototype, the
handoff, the React code and the results of the checks. The feature is `book-a-room`, and it has passed every checkpoint.

The first version of the app had been made with the skills of this plugin too, as the feature `book-now`. On the phone it was good. On a wide window
it was a phone screen that somebody had pulled wide, and some of its sentences could be false. An agent (model Opus 5.6) got a request of a few
sentences about that, and answers to its questions. The old feature is gone from this folder, because the new one replaces its only screen. Git keeps
it, with its brief for a new product: `git log --diff-filter=D -- examples/room-booking/docs/ux-superpowers/features/book-now` finds the commit.

**The approvals are samples.** No person approved anything. A script recorded them with the plugin's own code in the name of
`example-person`, who does not exist. They say `"assurance": "local-prompt"`, as real ones do, although nobody typed a command.
The answers of "the person" in the files came from the agent that led this trial. Only the decision to leave the two larger findings below is from a
real person, the owner of the plugin.

**The reviews really took place.** Other agents (Sonnet 5.6, for the last check of the running app Opus) made them, none of which
wrote any of the design or the code. Each saw only the files and what the plugin says a reviewer gets. The IDs in `evidence/` are theirs.
The results that said `fail` are still there, with what was changed because of them in `findings/`. The walk-through in `usability/` is simulated: no real person tried the app. The tests of the code were
recorded by its author, as the role says, and the author approved the handoff, as `agent:ux-lead`: by default an agent signs it.
Nineteen small findings are still open, and `ux status` lists them. No screen reader took part, and the tests ran in Chromium only. Nothing here
says that the app conforms to WCAG.

**Two larger findings were left as they are on purpose.** This is what somebody who uses the app notices:

- `FND-book-a-room-psuh`: a booking is 30 or 60 minutes at most, and nothing says how to keep the room for longer.
- `FND-book-a-room-iuo6`: "Somebody else was faster", when nobody was. The window has been open for a while, and the next meeting in the room is
  near. The person books 30 minutes, only 25 are left, and the server says no. Nothing was booked, that much is true. What a real server answers
  here is question 9 in `openapi.json`.

**What the app can still get wrong.** The blueprint names only the first of these; this list came later and is the full one. Here the app
cannot know better, because the server or the room calendar would have to say more:

- "Yours until 14:40" on the open sign, when the booking was cancelled in Outlook meanwhile. The app looks again when somebody comes back to the
  window. If somebody else has taken the room at once, it notices nothing.
- "Somebody else was faster", when it was the same person in another tab, on another device or in Outlook.
- "Birch was not booked", when the server still finishes a booking more than 10 seconds after the press.
- "Birch is no longer booked for you", when the server lists the room as free although it is still booked.
- "The connection is back", when the network is there and nothing gets through it.

And here the app could do better, besides the two above. These points are recorded as findings and wait for the next change, because
a new text has to be signed again and new code reviewed again:

- In some narrow windows, pressing "Book" widens the button, and the rooms below can move down. Most of these windows are between 377 and 394
  pixels wide, on a device with wide typefaces, such as some computers with Linux.
- "The server did not confirm the booking", when it did, but its answer got lost on the way or the page was loaded again before it came. The app
  then sends the person to Outlook, where the booking stands.
- "No answer yet" can stay without a button, when the clock of the device is set back in the seconds after a booking without an answer. It
  goes when the clock has caught up, at the latest when the booking would have ended.

The pictures that the reviewers of the design got are left out of this folder. The prototype shows the same states.

## Try the app

You need Node 22.12 or later. Copy this folder somewhere else first, so that no packages are installed inside the plugin. In the copy:

```text
npm install
npm run dev
```

There is no server behind it. A **stand-in** (`dev/stand-in-server.ts`) answers the two requests with made-up rooms. It is not part of the
build, and a test makes sure of that. The address chooses the case. These are the most
useful ones; `npm run dev` prints all 23:

| Address | What it shows |
|---|---|
| `http://localhost:5173/` | All goes well |
| `http://localhost:5173/?case=taken` | Somebody else was faster |
| `http://localhost:5173/?case=no-answer` | Book a room and wait 10 seconds: no answer comes. The app finds out what it can |
| `http://localhost:5173/?case=quick-failure` | Book a room: an error comes at once, but the server books the room three seconds later |
| `http://localhost:5173/?case=cancelled` | Book a room, wait five seconds, look at another tab and come back: the booking was cancelled in Outlook |
| `http://localhost:5173/?case=second-room` | Book a room, go back and book a second one: nobody knows if you have it |
| `http://localhost:5173/?case=booked-not-loaded` | Book a room and go back: your room stays in sight, but the free rooms cannot be loaded |
| `http://localhost:5173/?case=no-connection` | Book a room: the connection breaks, and is back after 20 seconds |
| `http://localhost:5173/?case=long-names` | Three rooms have a really long name |
| `http://localhost:5173/?case=none` | No room is free |

To use a real server, set `API_URL` to its address before `npm run dev`. `openapi.json` describes the two requests.

## Run the checks

```text
npm run build
npx vitest run
npx playwright install chromium
npx playwright test
```

`npm run build` checks the types too. The browser tests build the app and start it by themselves. In the repository of the plugin,
`.github/workflows/web.yml` runs the same checks in a copy on every push, except to branches that start with `trial/`.

## See where the feature stands

Below, `ux` stands for `node "<plugin folder>/scripts/ux.cjs"`, run in the copy. `<plugin folder>` holds `scripts/`.

```text
ux status book-a-room
```

The four checkpoints of a redesign say `passed`. Then change something, for example a text in `src/book-now/texts.ts`: `verified` is `stale`,
because its checks no longer cover the code. Change a requirement, and everything that rests on it opens again.

## What to look at

| File | What it is |
|---|---|
| `docs/ux-superpowers/features/book-a-room/brief.md` | What was wrong, what has to be better, what stays |
| `docs/ux-superpowers/features/book-a-room/blueprint.md` | The screen as text, and what can go wrong |
| `docs/ux-superpowers/features/book-a-room/wireframes/book.html` | The arrangement in each window, before any color |
| `docs/ux-superpowers/features/book-a-room/prototype/book.html` | The design. Opens without a server; the bar below shows every state |
| `docs/ux-superpowers/features/book-a-room/usability/simulated-1.json` | What a simulated walk-through found before the design was signed |
| `docs/ux-superpowers/features/book-a-room/handoff.md` | The criteria, the components, what the server answers, what is decided and what is open |
| `docs/ux-superpowers/features/app-check/` | The check of the old app: its findings, and which of them the redesign solved |
| `docs/ux-superpowers/project/system.html` | All colors, sizes and components on one page, taken from the code that was there |
| `docs/ux-superpowers/project/frontend-architecture.md` | The technical setup |
| `src/`, `e2e/` | The app and its browser tests. Each criterion has a test with its ID as a tag |

`src/book-now/` and `e2e/book-now.spec.ts` kept their names, because the redesign changed the code and did not start again. Do not copy `useBookNow.ts` and `useConnection.ts` in
it as a pattern for loading data. They are long because this app must never say something false about a booking, also when an answer is lost.
Most screens need much less.
