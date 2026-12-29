import { PATIENCE, readFreeRooms, type Minutes, type Room, type RoomsAnswer } from '../api/server.ts';
import type { Attempt, Booking, FreeRooms } from './state.ts';

/** `free`: every room that the server has listed, also for fewer minutes than chosen. */
export type Found = { is: 'list'; list: FreeRooms; free: Room[] } | Exclude<RoomsAnswer, { is: 'rooms' }>;

/**
 * The free rooms, and when nothing is free for 60 minutes also those for 30. All answers together take at most `patience`.
 *
 * `mine` are the bookings that the server has confirmed by now. If one of their rooms is free, that booking is gone. A booking that
 * is confirmed later must not be among them: this list says nothing about it. `unanswered` are those without a certain answer. If one
 * of their rooms is free, that booking did not work.
 */
export async function findRooms(minutes: Minutes, { mine, unanswered }: { mine: Booking[]; unanswered: Attempt[] }, patience = PATIENCE): Promise<Found> {
  const asked = Date.now();
  const start = performance.now();
  // The room of such a booking may be free for less than 60 minutes.
  const forMine = minutes === 60 && mine.length + unanswered.length > 0 ? readFreeRooms(30, patience) : undefined;
  const answer = await readFreeRooms(minutes, patience);
  if (answer.is !== 'rooms') return answer;
  const list: FreeRooms = { rooms: answer.rooms, checkedAt: Date.now() };
  const isEmpty = minutes === 60 && list.rooms.length === 0;
  const half = await (forMine ?? (isEmpty ? readFreeRooms(30, Math.max(0, start + patience - performance.now())) : undefined));
  const shorter = half?.is === 'rooms' ? half.rooms : undefined;
  if (isEmpty && shorter) list.shorter = shorter;
  const free = [...list.rooms, ...(shorter ?? [])];
  const gone = goneIn(free, mine);
  if (gone.length > 0) list.gone = gone;
  const failed = failedIn(free, unanswered, asked);
  if (failed.length > 0) list.failed = failed;
  return { is: 'list', list, free };
}

export const goneIn = (rooms: Room[], mine: Booking[]) => mine.filter(({ room }) => has(rooms, room));
/** The server may still have been at work on a booking when it was asked for the list. Such a list proves nothing. */
export const failedIn = (rooms: Room[], unanswered: Attempt[], asked: number) => unanswered.filter(({ room, since }) => since + PATIENCE <= asked && has(rooms, room));
export const has = (rooms: Room[], room: Room) => rooms.some(({ id }) => id === room.id);
