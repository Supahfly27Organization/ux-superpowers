import type { Room } from '../api/server.ts';
import { endOf, mayRun, type Attempt, type Booking, type Kept, type Untold } from './state.ts';

// The running bookings and those without a certain answer stay in the browser tab, so that they are still there after a reload, and
// after a way over a sign-in page.
const KEY = 'room-booking';

export function keep({ bookings, shown, open, unanswered, untold }: Kept) {
  const place = shown ? bookings.indexOf(shown) : -1;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ bookings, place, open, unanswered, untold }));
  } catch {
    // The browser does not allow it. Then a reload forgets them.
  }
}

/** What has ended by now is forgotten, also a booking without an answer whose time would be over. */
export function kept(now: number): Kept {
  const { bookings, place, open, unanswered, untold } = read();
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

function read(): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '');
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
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
