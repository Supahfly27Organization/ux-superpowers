import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Minutes } from '../api/server.ts';
import { findRooms } from './findRooms.ts';
import type { Attempt, Booking } from './state.ts';

const birch = { id: 'r-204', name: 'Birch' };
const maple = { id: 'r-205', name: 'Maple' };
let free: Record<Minutes, object[]>;

beforeEach(() => {
  vi.useFakeTimers({ now: 20_000 });
  vi.stubGlobal('fetch', async (path: string) => Response.json(free[path.endsWith('60') ? 60 : 30]));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tried = (since: number): Attempt => ({ room: birch, minutes: 30, since });
const mine: Booking = { room: maple, minutes: 30, start: 0 };

test('a room that is free ten seconds after the press was not booked, and not before', async () => {
  free = { 30: [birch], 60: [] };
  expect(await findRooms(30, { mine: [], unanswered: [tried(10_000)] })).toMatchObject({ list: { failed: [tried(10_000)] } });
  expect(await findRooms(30, { mine: [], unanswered: [tried(10_001)] })).not.toHaveProperty('list.failed');
});

test('with 60 minutes, a room that is free for only 30 counts too', async () => {
  free = { 30: [birch, maple], 60: [{ id: 'r-301', name: 'Elm' }] };
  expect(await findRooms(60, { mine: [mine], unanswered: [tried(0)] })).toMatchObject({ list: { rooms: [{ name: 'Elm' }], gone: [mine], failed: [tried(0)] } });
});
