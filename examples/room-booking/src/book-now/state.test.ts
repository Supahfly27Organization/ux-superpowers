import { expect, test } from 'vitest';
import type { Room } from '../api/server.ts';
import { reduce, startState, type Action, type Booking, type FreeRooms, type State } from './state.ts';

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
    { type: 'alone', notice: { is: 'unknown-device' } }, { type: 'load', minutes: 30, isPress: true },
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
    said: 'Birch is no longer booked for you. It is free again. 2 rooms are free for 30 minutes.',
  });
  // The same list again, or an older one that tells the same, says nothing new.
  expect(after(gone, { type: 'loaded', list: { ...list(birch, maple), gone: [mine] } }).ended).toHaveLength(1);
  expect(after(booked, { type: 'loaded', list: { ...list(birch), checkedAt: 1_750_000, gone: [mine] } }).said).toBe(
    'Your booking of Birch has ended. 1 room is free for 30 minutes.');
});
