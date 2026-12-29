# Example: the running order of a concert

A choir plans its concert in the browser. The conductor moves songs up and down, and the singers see the order on their phones. The app is
React with TypeScript, without a library for state. Moving a song can be undone by moving it back, so it shows at once.

## The values

| Value | Owner | Lives in |
|---|---|---|
| The songs and the place of each | Server | `programme` in `useProgramme.ts`, as `GET /concerts/{id}` sent it |
| Moves without an answer | This screen | `moves` in `useProgramme.ts`, by song |
| Moves that failed or are unknown | This screen | `troubles` in `useProgramme.ts`, by song |
| Which songs have notes on the screen | This screen | `openSong` in `ProgrammePage.tsx`, the ID and not the song |
| "Only songs with piano" | The address, because singers share it | `?piano=yes` |
| The order on the screen, the length of the concert | Computed | Nowhere |

Considered: a library for server data. One screen reads one address, so the helper of the project is enough.

## The moves lie over the server data

```ts
// src/programme/moves.ts
export interface Song { id: string; title: string; place: number }
export type Moves = ReadonlyMap<string, number>;

/** What people see: the order of the server with the moves that have no answer yet. */
export const inOrder = (songs: Song[], moves: Moves) =>
  songs.map((song) => ({ ...song, place: moves.get(song.id) ?? song.place })).sort((a, b) => a.place - b.place);

export function without<T>(all: ReadonlyMap<string, T>, id: string): ReadonlyMap<string, T> {
  const rest = new Map(all);
  rest.delete(id);
  return rest;
}
```

`place` is a number with room between two songs, such as 1500 between 1000 and 2000. So one move changes one song.

```ts
// src/programme/useProgramme.ts, the part that moves a song. The page is mounted anew for each concert.
const STORED_BY = 10_000; // After that, a move without an answer can no longer arrive.
type Trouble = { is: 'refused' | 'checking' | 'not-there' | 'nobody-knows'; song: Song; place: number };

const tell = (id: string, trouble?: Trouble) =>
  setTroubles((all) => (trouble ? new Map(all).set(id, trouble) : without(all, id)));

/** Reads the programme until a list comes that is newer than everything on the screen. */
async function readAgain() {
  for (;;) {
    const asked = ++clock.current;
    const list = await readProgramme(concert); // Ends after 10 seconds at the latest.
    if (!list) return undefined;
    if (asked > newest.current) {
      newest.current = asked;
      setSongs(list);
      return list;
    }
  }
}

async function move(song: Song, place: number) {
  if (moves.has(song.id) || troubles.get(song.id)?.is === 'checking') return; // Its buttons are off meanwhile.
  const earlier = troubles.get(song.id);
  tell(song.id);
  setMoves((all) => new Map(all).set(song.id, place));
  const answer = await sendMove(song.id, place); // Ends after 10 seconds at the latest.
  if (answer.is === 'moved') {
    newest.current = ++clock.current; // Lists that were asked for before this are older.
    setSongs((all) => all.map((one) => (one.id === song.id ? answer.song : one)));
  }
  // An earlier move that nobody knew about may be stored after all, so the list comes before the refusal.
  const list = answer.is === 'refused' ? await readAgain() : undefined;
  setMoves((all) => without(all, song.id));
  if (answer.is === 'refused') tell(song.id, !list && earlier?.is === 'nobody-knows' ? earlier : { is: 'refused', song, place });
  if (answer.is === 'unknown') await check(song, place, Date.now() + STORED_BY);
}

/** Asks until the move can no longer arrive. "Check again" calls it with the present time. */
async function check(song: Song, place: number, until: number) {
  tell(song.id, { is: 'checking', song, place });
  for (;;) {
    const isLast = Date.now() >= until;
    const list = await readAgain();
    if (list?.some((one) => one.id === song.id && one.place === place)) return tell(song.id);
    if (isLast) return tell(song.id, { is: list ? 'not-there' : 'nobody-knows', song, place });
    await pause(2000);
  }
}

/** A later list can still show the move. Then its message is out of date. */
const shown = [...troubles.values()].filter(({ song, place }) => !songs.some((one) => one.id === song.id && one.place === place));
```

Above the list stands one message for each song in `shown`:

| What the app knows | What people read | How it ends |
|---|---|---|
| The server refused the move | The server refused your last move of "Ave verum": the programme is printed already | "Close", or a new move of the song |
| No answer. The lists do not have the new place, or cannot be read | We do not know yet if "Ave verum" was moved. We are asking the server | By itself: after 10 seconds, or about 30 if the lists are slow |
| A list has the new place | Nothing. The song stands there | |
| The time is over, and the list still does not have it | Your move of "Ave verum" is not in the programme. The list shows what is saved | "Close", or a new move of the song |
| The time is over, and the list cannot be read | We do not know if "Ave verum" was moved | "Check again" |

## The tests

```ts
// src/programme/useProgramme.test.ts
test('a refused move goes back alone', async () => {
  const { result } = renderHook(() => useProgramme('spring'));
  await waitFor(() => expect(titles(result)).toEqual(['Ave verum', 'Moon river', 'Sanctus']));
  act(() => { result.current.move('Ave verum', 3500); result.current.move('Sanctus', 500); });
  expect(titles(result)).toEqual(['Sanctus', 'Moon river', 'Ave verum']);
  await act(() => server.refuse('Ave verum'));
  await waitFor(() => expect(titles(result)).toEqual(['Sanctus', 'Ave verum', 'Moon river']));
});
```

```ts
test('a move that is stored late is never called lost', async () => {
  vi.useFakeTimers();
  const { result } = await openProgramme();
  act(() => result.current.move('Ave verum', 3500));
  await act(() => server.lose('Ave verum', { storedAfter: 3000 }));
  expect(messages(result)).toEqual(['checking Ave verum']);
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(messages(result)).toEqual([]);
  expect(titles(result)).toEqual(['Moon river', 'Sanctus', 'Ave verum']);
});
```

Beside them: a move that is never stored, one while no list can be read, two that are refused, one that is refused after
"nobody knows", and a list that was asked for before an
answer and comes after it.

## In the notes of the `PCMP`

> Server: songs and places. Screen: moves without an answer, open song. Address: `piano`. Computed: the order, the length. Waits 10 seconds for an answer, and then asks for 10 more if the move has arrived (both assumed, see `handoff-notes.md`). No new package.
