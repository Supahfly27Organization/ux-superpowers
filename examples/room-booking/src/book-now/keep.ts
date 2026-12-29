import type { Room } from '../api/server.ts';
import { endOf, mayRun, type Attempt, type Booking, type Kept, type Untold } from './state.ts';

// The running bookings and those without an answer stay in the history entry of the browser tab, so that they are still there
// after a reload.
const KEY = 'bookings';

export function keep({ bookings, shown, open, unanswered, untold }: Kept) {
  const place = shown ? bookings.indexOf(shown) : -1;
  history.replaceState({ ...history.state, [KEY]: { bookings, place, open, unanswered, untold } }, '');
}

/** What has ended by now is forgotten, also a booking without an answer whose time would be over. */
export function kept(now: number): Kept {
  const { bookings, place, open, unanswered, untold } = (history.state?.[KEY] ?? {}) as Record<string, unknown>;
  const all = listOf(bookings, isBooking);
  const runs = (booking: Booking) => endOf(booking) > now;
  const shown = typeof place === 'number' ? all[place] : undefined;
  return {
    bookings: all.filter(runs),
    ...(shown && runs(shown) && { shown }),
    ...(isAttempt(open) && mayRun(open, now) && { open }),
    ...(isUntold(untold) && mayRun(untold, now) && { untold }),
    unanswered: listOf(unanswered, isAttempt).filter((one) => mayRun(one, now)),
  };
}

const listOf = <T>(value: unknown, isOne: (one: unknown) => one is T): T[] => (Array.isArray(value) && value.every(isOne) ? value : []);

function isBooking(value: unknown): value is Booking {
  const { start, end, runsUntil } = (value ?? {}) as Partial<Booking>;
  return hasRoom(value) && typeof start === 'number' && [end, runsUntil].every((time) => time === undefined || typeof time === 'number');
}

function isAttempt(value: unknown): value is Attempt {
  return hasRoom(value) && typeof (value as Partial<Attempt>).since === 'number';
}

function isUntold(value: unknown): value is Untold {
  return isAttempt(value) && ['taken', 'refused'].includes((value as Partial<Untold>).is ?? '');
}

function hasRoom(value: unknown) {
  const { room, minutes } = (value ?? {}) as Partial<Booking>;
  const { id, name } = (room ?? {}) as Partial<Room>;
  return typeof id === 'string' && typeof name === 'string' && (minutes === 30 || minutes === 60);
}
