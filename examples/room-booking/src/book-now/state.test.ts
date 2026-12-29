import { expect, test } from 'vitest';
import type { Room } from '../api/server.ts';
import { maybeMine, reduce, startState, type Action, type Attempt, type Booking, type FreeRooms, type State } from './state.ts';

const birch: Room = { id: 'r-204', name: 'Birch', floor: 2 };
const maple: Room = { id: 'r-205', name: 'Maple', floor: 2 };
const elm: Room = { id: 'r-301', name: 'Elm', floor: 3 };
const list = (...rooms: Room[]): FreeRooms => ({ rooms, checkedAt: 0 });
const booking = (room: Room): Booking => ({ room, minutes: 30, start: 0, end: 1_800_000 });
const after = (state: State, ...actions: Action[]) => actions.reduce(reduce, state);
const open = after(startState({ bookings: [], unanswered: [] }), { type: 'loaded', list: list(birch, maple) });

test('a second press books nothing', () => {
  const busy = after(open, { type: 'book', room: birch, now: 0 });
  expect(after(busy, { type: 'book', room: maple, now: 0 })).toBe(busy);
});

test('without a connection, a press books nothing', () => {
  const offline = after(open, { type: 'offline', list: list(birch) });
  expect(after(offline, { type: 'book', room: birch, now: 0 })).toBe(offline);
});

test('without a connection, an empty or missing list is not shown as rooms that were free', () => {
  const alone = { name: 'alone', notice: { is: 'offline' } };
  expect(after(open, { type: 'offline' }).phase).toEqual(alone);
  expect(after(open, { type: 'offline', list: list() }).phase).toEqual(alone);
});

test('a room that is yours is in no list', () => {
  const mine = after(open, { type: 'book', room: birch, now: 0 }, { type: 'booked', booking: booking(birch) });
  const free = { ...list(), shorter: [birch, elm], checkedAt: 1 };
  expect(after(mine, { type: 'loaded', list: list(birch, maple) }).phase).toEqual({ name: 'list', list: list(maple) });
  expect(after(mine, { type: 'loaded', list: free }).phase).toMatchObject({ list: { shorter: [elm] } });
  expect(after(mine, { type: 'reconnected', list: list(birch, maple) }).phase).toMatchObject({ list: list(maple) });
  expect(after(mine, { type: 'not-booked', is: 'taken', room: maple, list: list(birch, elm) }).phase).toMatchObject({ list: list(elm) });
});

test('the end of a booking is told until the next press', () => {
  const mine = booking(birch);
  const ended = after(open, { type: 'booked', booking: mine }, { type: 'ended', bookings: [mine] });
  expect(ended).toMatchObject({ mine: [], ended: [mine], said: 'Your booking of Birch has ended.' });
  const byItself = after(ended, { type: 'load', minutes: 30, isPress: false }, { type: 'loaded', list: list(maple) });
  expect(byItself.said).toBe('Your booking of Birch has ended. 1 room is free for 30 minutes.');
  for (const press of [{ type: 'load', minutes: 60, isPress: true }, { type: 'book', room: maple, now: 0 }, { type: 'show', booking: booking(elm) }] satisfies Action[]) {
    expect(after(byItself, press).ended).toEqual([]);
  }
});

test('says how many rooms are free, and what else is possible', () => {
  const said = (free: FreeRooms) => after(startState({ bookings: [], unanswered: [] }), { type: 'load', minutes: 60, isPress: true }, { type: 'loaded', list: free }).said;
  expect(said(list(birch, maple))).toBe('2 rooms are free for 60 minutes.');
  expect(said({ ...list(), shorter: [birch, maple] })).toBe('No room is free for 60 minutes. 2 rooms are free for 30.');
  expect(said({ ...list(), shorter: [] })).toBe('No room is free for 60 minutes. None is free for 30 either.');
  expect(said(list())).toBe('No room is free for 60 minutes.');
});

test('a booking without an answer stays open until the app knows more, or the person leaves', () => {
  const asked = after(open, { type: 'book', room: maple, now: 5 }, { type: 'look-up', isPress: false }, { type: 'alone', notice: { is: 'unknown', room: maple } });
  expect(asked.open).toEqual({ room: maple, minutes: 30, since: 5 });
  expect(after(asked, { type: 'show', booking: booking(birch) }).open).toBe(asked.open);
  const answers: Action[] = [
    { type: 'booked', booking: booking(maple) }, { type: 'not-booked', is: 'not-booked', room: maple, list: list(maple) },
    { type: 'load', minutes: 30, isPress: true },
  ];
  for (const answer of answers) expect(after(asked, answer).open).toBeUndefined();
  // A second try that ends with taken may be the first one that worked.
  expect(after(asked, answers[1]!).unanswered).toHaveLength(1);
  expect(after(asked, answers[0]!).unanswered).toEqual([]);
});

test('a reload leads back to the open question, or to the open sign', () => {
  const question = { room: maple, minutes: 60 as const, since: 5 };
  const mine = booking(birch);
  const reloaded = startState({ bookings: [mine], open: question, unanswered: [] });
  expect(reloaded).toMatchObject({ phase: { notice: { is: 'checking', isReloaded: true } }, minutes: 60, focus: { on: 'result' }, unanswered: [question] });
  expect(startState({ bookings: [mine], shown: mine, open: question, unanswered: [] })).toMatchObject({ phase: { name: 'booked' }, open: question });
});

test('the end of a booking is still said when a question takes the place of its sign', () => {
  const mine = booking(birch);
  const state = after(startState({ bookings: [mine], shown: mine, open: { room: maple, minutes: 30, since: 5 }, unanswered: [] }), { type: 'ended', bookings: [mine] }, { type: 'look-up', isPress: false });
  expect(state).toMatchObject({ phase: { notice: { is: 'checking' } }, ended: [mine], said: 'Your booking of Birch has ended.' });
});

test('an answer that came without a connection waits until a plate tells it', () => {
  const waiting = after(open, { type: 'book', room: birch, now: 0 }, { type: 'offline', list: list(maple), outcome: 'taken' });
  expect(waiting).toMatchObject({ phase: { list: list(maple), notice: { is: 'offline' } }, outages: 1, untold: { room: birch, is: 'taken' } });
  expect(waiting.open).toBeUndefined();
  const told = after(waiting, { type: 'reconnected', list: list(birch, maple, elm) });
  expect(told).toMatchObject({
    phase: { list: list(maple, elm), notice: { is: 'taken', room: birch, keepsSpace: true } }, focus: { on: 'result' },
    said: 'The connection is back. 2 rooms are free for 30 minutes.',
  });
  expect(told.untold).toBeUndefined();
  const later = after(waiting, { type: 'show', booking: booking(elm) }, { type: 'load', minutes: 30, isPress: true }, { type: 'loaded', list: list(maple) });
  expect(later.phase).toMatchObject({ notice: { is: 'taken', room: birch } });
});

test('a try without an answer counts as long as its booking would run', () => {
  const tried = after(open, { type: 'book', room: birch, now: 0 }, { type: 'look-up', isPress: false }, { type: 'not-booked', is: 'not-booked', room: birch, list: list(birch, maple) });
  expect(after(tried, { type: 'book', room: maple, now: 1_799_999 }).unanswered).toHaveLength(1);
  expect(after(tried, { type: 'book', room: maple, now: 1_800_000 }).unanswered).toEqual([]);
});

test('a booking is gone when a list from after its confirmation has its room, and only then', () => {
  const mine = booking(birch);
  const booked = after(open, { type: 'book', room: birch, now: 0 }, { type: 'booked', booking: mine });
  expect(after(booked, { type: 'loaded', list: list(birch, maple) })).toMatchObject({ mine: [mine], ended: [], phase: { list: list(maple) } });
  const gone = after(booked, { type: 'loaded', list: { ...list(birch, maple), gone: [mine] } });
  expect(gone).toMatchObject({
    mine: [], ended: [{ room: birch, isGone: true }], phase: { list: { rooms: [birch, maple] } },
    said: 'Birch is no longer booked for you. 2 rooms are free for 30 minutes.',
  });
  // The same list again, or an older one that tells the same, says nothing new.
  expect(after(gone, { type: 'loaded', list: { ...list(birch, maple), gone: [mine] } }).ended).toHaveLength(1);
  expect(after(booked, { type: 'loaded', list: { ...list(birch), checkedAt: 1_750_000, gone: [mine] } }).said).toBe(
    'Your booking of Birch has ended. 1 room is free for 30 minutes.');
});

const MINUTE = 60_000;
/** Birch was booked at 0, and the app has said that it was not. */
const notBooked = after(
  open, { type: 'book', room: birch, now: 0 }, { type: 'look-up', isPress: false },
  { type: 'not-booked', is: 'not-booked', room: birch, list: { rooms: [birch, maple], checkedAt: 11_000 } },
);
const reloaded = (state: State, rooms: Room[], checkedAt: number, isOnPlate = true) =>
  after(state, { type: 'load', minutes: 30, isPress: false }, { type: 'loaded', list: { rooms, checkedAt }, isOnPlate });
const maybes = (state: State) => maybeMine(state).map(({ room }) => room.name);

test('a room that was not booked and is taken at a later look is perhaps theirs', () => {
  expect(reloaded(notBooked, [birch, maple], MINUTE).phase).toMatchObject({ name: 'list', notice: { is: 'not-booked' } });
  const taken = reloaded(notBooked, [maple], MINUTE);
  expect(taken).toMatchObject({ phase: { name: 'alone', notice: { is: 'taken-again', room: birch } }, open: { room: birch, since: 0, isTaken: true }, focus: { on: 'result' } });
  // The person leaves the plate. What it said stays in sight, until the booking would be over.
  expect(maybes(taken)).toEqual([]);
  const left = after(taken, { type: 'load', minutes: 30, isPress: true, focus: 'title' });
  expect(left.open).toBeUndefined();
  expect(maybes(left)).toEqual(['Birch']);
  expect(maybes(after(left, { type: 'forget', now: 30 * MINUTE - 1 }))).toEqual(['Birch']);
  expect(maybes(after(left, { type: 'forget', now: 30 * MINUTE }))).toEqual([]);
  // After its time, it says nothing new.
  expect(reloaded(notBooked, [maple], 30 * MINUTE)).toMatchObject({ phase: { name: 'list' }, focus: { on: 'title' } });
});

test('a room whose next meeting starts too soon is in no list, but nobody has taken it', () => {
  const short = { ...birch, freeUntil: 40 * MINUTE };
  const state = after(open, { type: 'book', room: short, now: 0 }, { type: 'look-up', isPress: false }, { type: 'not-booked', is: 'not-booked', room: short, list: { rooms: [short], checkedAt: 11_000 } });
  expect(reloaded(state, [maple], 10 * MINUTE).phase).toMatchObject({ name: 'alone' });
  expect(reloaded(state, [maple], 10 * MINUTE + 1)).toMatchObject({ phase: { name: 'list', notice: { is: 'not-booked', at: 11_000 } }, focus: { on: 'result' } });
});

test('a room that is free for fewer minutes than chosen was not taken, whatever was known of its end', () => {
  const far = { ...birch, freeUntil: 90 * MINUTE };
  const attempt = { room: far, minutes: 60 as const, since: 0 };
  const state = after({ ...open, minutes: 60 }, { type: 'book', room: far, now: 0 }, { type: 'look-up', isPress: false }, { type: 'not-booked', is: 'not-booked', room: far, list: { rooms: [far], checkedAt: 11_000 } });
  const loading = after(state, { type: 'load', minutes: 60, isPress: false });
  const later = { rooms: [maple], checkedAt: 2 * MINUTE };
  expect(after(loading, { type: 'loaded', list: { ...later, failed: [attempt] } }).phase).toMatchObject({ name: 'list', notice: { is: 'not-booked', at: 2 * MINUTE } });
  expect(after(loading, { type: 'loaded', list: later }).phase).toMatchObject({ name: 'alone', notice: { is: 'taken-again' } });
});

test('a no of the server is kept before the next list is there', () => {
  const lost = after(open, { type: 'book', room: birch, now: 0 }, { type: 'lost' });
  expect(lost).toMatchObject({ untold: { room: birch, is: 'taken' }, unanswered: [] });
  expect(lost.open).toBeUndefined();
  const told = after(lost, { type: 'not-booked', is: 'taken', room: birch, list: list(maple) });
  expect(told.phase).toMatchObject({ notice: { is: 'taken', room: birch, until: 30 * MINUTE } });
  expect(told.untold).toBeUndefined();
});

test('a list that nobody asked for and that does not come changes nothing', () => {
  for (const before of [open, notBooked]) {
    const loading = after(before, { type: 'load', minutes: 30, isPress: false });
    expect(after(loading, { type: 'kept' })).toMatchObject({ phase: before.phase, said: '' });
  }
  const pressed = after(notBooked, { type: 'load', minutes: 30, isPress: true });
  expect(pressed.phase).toEqual({ name: 'loading' });
  expect(after(pressed, { type: 'kept' })).toBe(pressed);
});

test('"was already taken" stays true, "The connection is back." only as long as nobody was away', () => {
  const taken = after(open, { type: 'book', room: birch, now: 0 }, { type: 'not-booked', is: 'taken', room: birch, list: list(maple) });
  expect(reloaded(taken, [birch, maple], 29 * MINUTE).phase).toMatchObject({ notice: { is: 'taken' } });
  expect(reloaded(taken, [birch, maple], 30 * MINUTE).phase).not.toHaveProperty('notice');
  const back = after(open, { type: 'offline', list: list(maple) }, { type: 'reconnected', list: list(maple) });
  expect(reloaded(back, [maple], MINUTE).phase).toMatchObject({ notice: { is: 'connected' } });
  expect(reloaded(back, [maple], MINUTE + 1)).toMatchObject({ phase: { list: { rooms: [maple] } }, focus: { on: 'title' } });
});

test('a room may be theirs until a list shows it as free, it is booked, or its time is over', () => {
  const tried: Attempt = { room: birch, minutes: 30, since: 0 };
  const left = after(startState({ bookings: [], unanswered: [tried] }), { type: 'loaded', list: list(maple) });
  expect(maybes(left)).toEqual(['Birch']);
  expect(maybes(after(left, { type: 'load', minutes: 60, isPress: true }, { type: 'loaded', list: list(birch) }))).toEqual(['Birch']);
  expect(maybes(after(left, { type: 'loaded', list: { ...list(birch), failed: [tried] } }))).toEqual([]);
  expect(maybes(after(left, { type: 'booked', booking: booking(birch) }))).toEqual([]);
  expect(maybes(after(left, { type: 'booked', booking: booking(maple) }))).toEqual(['Birch']);
  // The plate that asks about the room says it itself.
  expect(maybes(after(left, { type: 'alone', notice: { is: 'checking', room: birch } }))).toEqual([]);
  expect(maybes(after(left, { type: 'alone', notice: { is: 'checking', room: maple } }))).toEqual(['Birch']);
});

test('after a second try that ends with taken, the question is about the first one', () => {
  const again = after(notBooked, { type: 'book', room: birch, now: 5 * MINUTE }, { type: 'alone', notice: { is: 'taken-again', room: birch } });
  expect(again).toMatchObject({ open: { since: 0, isTaken: true }, unanswered: [{ since: 0 }] });
  const { open: question, unanswered } = again;
  const reopened = startState({ bookings: [], open: question!, unanswered });
  expect(reopened).toMatchObject({ phase: { notice: { is: 'taken-again' } }, unanswered });
});
