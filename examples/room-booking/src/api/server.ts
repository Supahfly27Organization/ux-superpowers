// Both requests to the server, as openapi.json describes them, and what their failures mean.

export type Minutes = 30 | 60;

/** A room that is free now. What the server left out or sent in another form is missing. */
export interface Room {
  id: string;
  name: string;
  floor?: number;
  seats?: number;
  /** Times are milliseconds since 1970. */
  freeUntil?: number;
}

export type RoomsAnswer =
  | { is: 'rooms'; rooms: Room[] }
  /** The sign-in has expired, or the device is not in the network of the company. */
  | { is: 'not-let-in' }
  | { is: 'no-answer' }
  | { is: 'offline' };

export type BookingAnswer =
  /** `ahead`: how many milliseconds the clock of this device is ahead of the server. Missing when they agree, or nobody knows. */
  | { is: 'booked'; start?: number; end?: number; ahead?: number }
  | { is: 'taken' }
  | { is: 'refused' }
  /** The booking may have arrived. Nobody knows. So it is also after 401 and 403: a sign-in in between can swallow the answer. */
  | { is: 'uncertain' };

/** How long the app waits for an answer. */
export const PATIENCE = 10_000;
/** The header with the time of the server has only seconds, and the answer needs some time. */
const NOTICEABLE = 30_000;

export async function readFreeRooms(minutes: Minutes, patience = PATIENCE): Promise<RoomsAnswer> {
  const answer = await ask(`/rooms/free?minutes=${minutes}`, {}, patience);
  if (!answer) return { is: navigator.onLine ? 'no-answer' : 'offline' };
  if (isNotLetIn(answer.status)) return { is: 'not-let-in' };
  if (answer.status !== 200 || !Array.isArray(answer.body)) return { is: 'no-answer' };
  const rooms = answer.body.map(toRoom).filter((room) => room !== undefined);
  // A list in which no room can be used is no list. It would look as if nothing were free.
  return rooms.length === 0 && answer.body.length > 0 ? { is: 'no-answer' } : { is: 'rooms', rooms };
}

export async function bookRoom(roomId: string, minutes: Minutes): Promise<BookingAnswer> {
  const answer = await ask('/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roomId, minutes }),
  }, PATIENCE);
  if (!answer) return { is: 'uncertain' };
  const { status, body, ahead } = answer;
  if (status === 201) return { is: 'booked', ...toTimes(body), ...(Math.abs(ahead) >= NOTICEABLE && { ahead }) };
  if (status === 409) return { is: 'taken' };
  // 408 says that the server stopped waiting, not what it did.
  return { is: status >= 400 && status < 500 && status !== 408 && !isNotLetIn(status) ? 'refused' : 'uncertain' };
}

const isNotLetIn = (status: number) => status === 401 || status === 403;

/** Status and body of the answer, or nothing if none came in time. A body that is no JSON is undefined. */
async function ask(path: string, init: RequestInit, patience: number): Promise<{ status: number; body: unknown; ahead: number } | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), patience);
  try {
    const response = await fetch(path, { ...init, cache: 'no-store', signal: controller.signal });
    const sent = Date.parse(response.headers.get('Date') ?? '');
    const ahead = Number.isNaN(sent) ? 0 : Date.now() - sent;
    const body: unknown = await response.json().catch(() => undefined);
    return { status: response.status, body, ahead };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

function toRoom(value: unknown): Room | undefined {
  const { id, name, floor, seats, freeUntil } = fields(value);
  if (typeof id !== 'string' || id === '' || typeof name !== 'string' || name.trim() === '') return undefined;
  const room: Room = { id, name: name.trim() };
  if (Number.isInteger(floor)) room.floor = floor as number;
  if (Number.isInteger(seats) && (seats as number) > 0) room.seats = seats as number;
  const until = toTime(freeUntil);
  if (until !== undefined) room.freeUntil = until;
  return room;
}

function toTimes(value: unknown): { start?: number; end?: number } {
  const body = fields(value);
  const start = toTime(body.start);
  const end = toTime(body.end);
  return {
    ...(start !== undefined && { start }),
    ...(end !== undefined && end > (start ?? Date.now()) && { end }),
  };
}

function toTime(value: unknown): number | undefined {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? undefined : time;
}

const fields = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
