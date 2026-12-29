import { beforeEach, expect, test, vi } from 'vitest';
import { keep, kept } from './keep.ts';
import type { Attempt, Booking } from './state.ts';

const birch: Booking = { room: { id: 'r-204', name: 'Birch' }, minutes: 30, start: 0, end: 1_800_000 };
const maple: Booking = { room: { id: 'r-205', name: 'Maple' }, minutes: 60, start: 0 };
const elm: Attempt = { room: { id: 'r-301', name: 'Elm' }, minutes: 30, since: 0 };
const none = { bookings: [], unanswered: [] };

const KEY = 'room-booking';
let storage: Map<string, string>;
beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => void storage.set(key, value) });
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

test('ignores what it does not know', () => {
  const others = ['', '{', 'null', '5', '{"bookings":5}', JSON.stringify({ bookings: [{ room: 'Birch' }], place: 0, open: { room: 'Elm' }, unanswered: 'Elm' })];
  for (const other of others) {
    storage.set(KEY, other);
    expect(kept(1), other).toEqual(none);
  }
});

test('a browser that keeps nothing does not stop the app', () => {
  const refuse = () => { throw new DOMException('Not allowed', 'SecurityError'); };
  vi.stubGlobal('sessionStorage', { getItem: refuse, setItem: refuse });
  expect(() => keep({ ...none, bookings: [birch] })).not.toThrow();
  expect(kept(1)).toEqual(none);
});
