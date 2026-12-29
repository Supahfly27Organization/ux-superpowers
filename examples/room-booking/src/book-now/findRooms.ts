import { PATIENCE, readFreeRooms, type Minutes, type Room, type RoomsAnswer } from '../api/server.ts';
import type { Booking, FreeRooms } from './state.ts';

export type Found = { is: 'list'; list: FreeRooms } | Exclude<RoomsAnswer, { is: 'rooms' }>;

/**
 * The free rooms, and when nothing is free for 60 minutes also those for 30. All answers together take at most `patience`.
 *
 * `mine` are the bookings that the server has confirmed by now. If one of their rooms is free, that booking is gone. A booking that
 * is confirmed later must not be among them: this list says nothing about it.
 */
export async function findRooms(minutes: Minutes, mine: Booking[], patience = PATIENCE): Promise<Found> {
  const start = performance.now();
  // The room of a cancelled booking may be free for less than 60 minutes.
  const forMine = minutes === 60 && mine.length > 0 ? readFreeRooms(30, patience) : undefined;
  const answer = await readFreeRooms(minutes, patience);
  if (answer.is !== 'rooms') return answer;
  const list: FreeRooms = { rooms: answer.rooms, checkedAt: Date.now() };
  const isEmpty = minutes === 60 && list.rooms.length === 0;
  const half = await (forMine ?? (isEmpty ? readFreeRooms(30, Math.max(0, start + patience - performance.now())) : undefined));
  const shorter = half?.is === 'rooms' ? half.rooms : undefined;
  if (isEmpty && shorter) list.shorter = shorter;
  const gone = goneIn([...list.rooms, ...(shorter ?? [])], mine);
  if (gone.length > 0) list.gone = gone;
  return { is: 'list', list };
}

export const goneIn = (rooms: Room[], mine: Booking[]) => mine.filter(({ room }) => rooms.some(({ id }) => id === room.id));
