import { beforeEach, expect, test, vi } from 'vitest';
import { keep, kept } from './keep.ts';
import type { Attempt, Booking } from './state.ts';

const birch: Booking = { room: { id: 'r-204', name: 'Birch' }, minutes: 30, start: 0, end: 1_800_000 };
const maple: Booking = { room: { id: 'r-205', name: 'Maple' }, minutes: 60, start: 0 };
const elm: Attempt = { room: { id: 'r-301', name: 'Elm' }, minutes: 30, since: 0 };
const none = { bookings: [], unanswered: [] };

beforeEach(() => {
  const history = { state: null as unknown, replaceState: (state: unknown) => { history.state = structuredClone(state); } };
  vi.stubGlobal('history', history);
});

test('keeps the bookings, the open sign and what has no answer', () => {
  keep({ bookings: [birch, maple], shown: maple, open: elm, unanswered: [elm] });
  expect(kept(1)).toEqual({ bookings: [birch, maple], shown: maple, open: elm, unanswered: [elm] });
  keep({ ...none, untold: { ...elm, is: 'taken' } });
  expect(kept(1)).toEqual({ ...none, untold: { ...elm, is: 'taken' } });
  expect(kept(1_800_000)).toEqual(none);
  keep({ ...none, bookings: [birch] });
  expect(kept(1)).toEqual({ ...none, bookings: [birch] });
});

test('forgets what has ended, or would have', () => {
  keep({ bookings: [birch, maple], shown: birch, open: elm, unanswered: [elm] });
  expect(kept(1_800_000)).toEqual({ ...none, bookings: [maple] });
  expect(kept(3_600_000)).toEqual(none);
});

test('leaves the rest of the history entry alone, and ignores what it does not know', () => {
  history.replaceState({ other: 1 }, '');
  keep({ ...none, bookings: [birch] });
  expect(history.state).toMatchObject({ other: 1 });
  for (const state of [null, { bookings: 5 }, { bookings: { bookings: [{ room: 'Birch' }], place: 0, open: { room: 'Elm' }, unanswered: 'Elm' } }]) {
    history.replaceState(state, '');
    expect(kept(1)).toEqual(none);
  }
});
