# Example: one screen from a brief to checked code

"Book a room now" is a small app for an office. People stand in front of the meeting rooms, see which ones are free, choose 30 or 60
minutes and book one with a press. This folder holds the whole way: the brief, the design with its prototype, the handoff, the React
code and the results of the checks. The feature is `book-now`, and it has passed every checkpoint.

An agent (model Opus 5.6) did the work with the skills of this plugin. It got a request of a few sentences and answers to its questions.

**The approvals are samples.** No person approved anything. A script recorded them with the plugin's own code in the name of
`example-person`, who does not exist. They say `"assurance": "local-prompt"`, as real ones do, although nobody typed a command.
The answers of "the person" in the files came from the agent that led this trial.

**The reviews really took place.** Other agents (model Sonnet 5.6) made them, none of which wrote any of the design or the code. Each saw
only the files and what the plugin says a reviewer gets. Four of them looked again after corrections. The IDs in `evidence/` are theirs. The results that said `fail` are still there, with
what was changed because of them in `findings/`. The first tests of the code were recorded by its author, as the role says.
Three small findings are still open, and `ux status` lists them. No person and no screen reader took part, and the tests ran in
Chromium only. Nothing here says that the app conforms to WCAG.

Two things were left out of this folder: the Playwright report, which holds paths of the computer it ran on, and the pictures that
the reviewers of the design got. The prototype shows the same states.

## Try the app

You need Node 22.12 or later. Copy this folder somewhere else first, so that no packages are installed inside the plugin. In the copy:

```text
npm install
npm run dev
```

There is no server behind it. A **stand-in** (`dev/stand-in-server.ts`) answers the two requests with made-up rooms. It is not part of the
build, and a test makes sure of that. The address chooses the case. These are the most
useful ones; `npm run dev` prints all 20:

| Address | What it shows |
|---|---|
| `http://localhost:5173/` | All goes well |
| `http://localhost:5173/?case=taken` | Somebody else was faster |
| `http://localhost:5173/?case=no-answer` | Book a room and wait 10 seconds: no answer comes. The app finds out what it can |
| `http://localhost:5173/?case=second-room` | Go back and book a second room: nobody knows if you have it |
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
`.github/workflows/web.yml` runs the same checks in a copy on every push.

## See where the feature stands

Below, `ux` stands for `node "<plugin folder>/scripts/ux.cjs"`, run in the copy. `<plugin folder>` holds `scripts/`.

```text
ux status book-now
```

All five checkpoints say `passed`. Then change something, for example a text in `src/book-now/texts.ts`: `verified` is `stale`, because its
checks no longer cover the code. Change a requirement, and everything that rests on it opens again.

## What to look at

| File | What it is |
|---|---|
| `docs/ux-superpowers/features/book-now/brief.md` | Goal, people, measures, character, assumptions |
| `docs/ux-superpowers/features/book-now/blueprint.md` | The screen as text, and what can go wrong |
| `docs/ux-superpowers/features/book-now/prototype/book.html` | The design. Opens without a server; the bar below shows every state |
| `docs/ux-superpowers/features/book-now/handoff.md` | What is decided, what is open, and the test data |
| `docs/ux-superpowers/project/frontend-architecture.md` | The technical setup that was agreed before the code |
| `src/`, `e2e/` | The app and its browser tests. Each criterion has a test with its ID as a tag |
