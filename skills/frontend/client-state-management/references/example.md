# Example: the running order of a concert

A choir plans its concert in the browser. The conductor moves songs up and down, and the singers see the order on their phones. The app is
React with TypeScript, without a library for state. Moving a song can be undone by moving it back, so it shows at once.

## The values

| Value | Owner | Lives in |
|---|---|---|
| The songs and the place of each | Server | `programme` in `useProgramme.ts`, as `GET /concerts/{id}` sent it |
| Moves without an answer | This screen | `moves` in `useProgramme.ts`, by song |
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

export function without(moves: Moves, id: string): Moves {
  const rest = new Map(moves);
  rest.delete(id);
  return rest;
}
```

`place` is a number with room between two songs, such as 1500 between 1000 and 2000. So one move changes one song.

```ts
// src/programme/useProgramme.ts, the part that moves a song
async function move(song: Song, place: number) {
  if (moves.has(song.id)) return; // Its buttons are off until the answer is there.
  setMoves((all) => new Map(all).set(song.id, place));
  const answer = await sendMove(song.id, place); // Ends after 10 seconds at the latest.
  confirmed.current += 1; // Lists that were asked for before this are older.
  if (answer.is === 'moved') setSongs((all) => all.map((one) => (one.id === song.id ? answer.song : one)));
  setMoves((all) => without(all, song.id));
  if (answer.is === 'refused') setTrouble({ is: 'refused', song });
  if (answer.is === 'unknown') {
    setTrouble({ is: 'unknown', song });
    const list = await readAgain();
    if (!list) return; // Still unknown. Each later list looks again.
    const isThere = list.some((one) => one.id === song.id && one.place === place);
    setTrouble(isThere ? undefined : { is: 'not-moved', song });
  }
}
```

| What happened | What people read above the list |
|---|---|
| Refused | "Ave verum" is back in its old place: the programme is printed already |
| No answer | We do not know if "Ave verum" was moved. Asking the server |
| No answer, and the list cannot be read | The same, until a list comes |
| No answer, then a list with the new place | Nothing. The move counts |
| No answer, then a list with the old place | "Ave verum" was not moved. It is back in its old place |

## The tests

```ts
// src/programme/useProgramme.test.ts
test('a refused move goes back alone', async () => {
  const { result } = renderHook(() => useProgramme('spring'));
  await waitFor(() => expect(titles(result)).toEqual(['Ave verum', 'Moon river', 'Sanctus']));
  act(() => { result.current.move('Ave verum', 3500); result.current.move('Sanctus', 500); });
  expect(titles(result)).toEqual(['Sanctus', 'Moon river', 'Ave verum']);
  await act(() => server.refuse('Ave verum'));
  expect(titles(result)).toEqual(['Sanctus', 'Ave verum', 'Moon river']);
});
```

Beside it: a list that was asked for before the answer and comes after it, and a move without any answer.

## In the notes of the `PCMP`

> Server: songs and places. Screen: moves without an answer, open song. Address: `piano`. Computed: the order, the length. Waits 10 seconds for a move (assumed, the choir has not decided it). No new package.
