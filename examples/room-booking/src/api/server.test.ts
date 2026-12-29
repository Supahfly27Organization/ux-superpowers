import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { bookRoom, readFreeRooms } from './server.ts';

const fetched = vi.fn<typeof fetch>();
const answer = (status: number, body?: unknown) => fetched.mockResolvedValueOnce(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
const isOnline = (onLine: boolean) => vi.stubGlobal('navigator', { onLine });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2027-01-11T14:10:00+01:00') });
  vi.stubGlobal('fetch', fetched);
  isOnline(true);
});
afterEach(() => {
  fetched.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const birch = { id: 'r-204', name: 'Birch', floor: 2, seats: 6, freeUntil: '2027-01-11T15:00:00+01:00' };

test('reads rooms, and leaves out what cannot be used', async () => {
  answer(200, [birch, { id: 'r-1', name: ' Oak ', floor: '1', seats: 0, freeUntil: 'soon' }, { name: 'No id' }, { id: 'r-2', name: ' ' }, null, 'Elm']);
  expect(await readFreeRooms(30)).toEqual({
    is: 'rooms',
    rooms: [{ id: 'r-204', name: 'Birch', floor: 2, seats: 6, freeUntil: Date.parse('2027-01-11T15:00:00+01:00') }, { id: 'r-1', name: 'Oak' }],
  });
  expect(fetched.mock.calls[0]![0]).toBe('/rooms/free?minutes=30');
});

test('a ground floor and a basement are floors', async () => {
  answer(200, [{ ...birch, floor: 0 }, { ...birch, id: 'r-3', floor: -1 }]);
  expect(await readFreeRooms(30)).toMatchObject({ rooms: [{ floor: 0 }, { floor: -1 }] });
});

test('an empty list is an answer', async () => {
  answer(200, []);
  expect(await readFreeRooms(60)).toEqual({ is: 'rooms', rooms: [] });
});

test.each([[200, { rooms: [] }], [200, '<html>Sign in</html>'], [200, [{ room: 'Birch' }]], [500, []], [404, []]])('%i with %j is no list', async (status, body) => {
  answer(status, body);
  expect(await readFreeRooms(30)).toEqual({ is: 'no-answer' });
});

test.each([401, 403])('%i means that the server does not let the person in, and is no "no" to a booking', async (status) => {
  answer(status);
  expect(await readFreeRooms(30)).toEqual({ is: 'not-let-in' });
  answer(status);
  expect(await bookRoom('r-204', 30)).toEqual({ is: 'uncertain' });
});

test('without an answer, the browser tells if there is a connection', async () => {
  fetched.mockRejectedValue(new TypeError('Failed to fetch'));
  expect(await readFreeRooms(30)).toEqual({ is: 'no-answer' });
  isOnline(false);
  expect(await readFreeRooms(30)).toEqual({ is: 'offline' });
});

test('gives up after ten seconds', async () => {
  fetched.mockImplementation((_, init) => new Promise((_done, fail) => init!.signal!.addEventListener('abort', () => fail(new Error('aborted')))));
  const booking = bookRoom('r-204', 30);
  await vi.advanceTimersByTimeAsync(9_900);
  expect(await Promise.race([booking, 'still waiting'])).toBe('still waiting');
  await vi.advanceTimersByTimeAsync(200);
  expect(await booking).toEqual({ is: 'uncertain' });
});

test('books with the times of the server', async () => {
  answer(201, { id: 'b-1', roomId: 'r-204', start: '2027-01-11T14:10:00+01:00', end: '2027-01-11T14:40:00+01:00' });
  expect(await bookRoom('r-204', 30)).toEqual({ is: 'booked', start: Date.parse('2027-01-11T14:10:00+01:00'), end: Date.parse('2027-01-11T14:40:00+01:00') });
  const [path, init] = fetched.mock.calls[0]!;
  expect([path, init!.method, init!.body]).toEqual(['/bookings', 'POST', '{"roomId":"r-204","minutes":30}']);
});

test('201 is a booking, even if the rest of the answer cannot be used', async () => {
  answer(201, 'Created');
  expect(await bookRoom('r-204', 30)).toEqual({ is: 'booked' });
  answer(201, { start: '2027-01-11T14:10:00+01:00', end: '2027-01-11T14:10:00+01:00' });
  expect(await bookRoom('r-204', 30)).toEqual({ is: 'booked', start: Date.parse('2027-01-11T14:10:00+01:00') });
});

test.each([[409, 'taken'], [400, 'refused'], [404, 'refused'], [422, 'refused'], [408, 'uncertain'], [500, 'uncertain'], [503, 'uncertain'], [200, 'uncertain'], [204, 'uncertain']])(
  '%i to a booking means %s', async (status, is) => {
    fetched.mockResolvedValueOnce(new Response(null, { status }));
    expect(await bookRoom('r-204', 30)).toEqual({ is });
  });

test.each([['Mon, 11 Jan 2027 12:50:00 GMT', { ahead: 1_200_000 }], ['Mon, 11 Jan 2027 13:30:00 GMT', { ahead: -1_200_000 }], ['Mon, 11 Jan 2027 13:09:50 GMT', {}], ['soon', {}]])(
  'compares the clock of the device with that of the server: %s', async (date, more) => {
    fetched.mockResolvedValueOnce(new Response(null, { status: 201, headers: { Date: date } }));
    expect(await bookRoom('r-204', 30)).toEqual({ is: 'booked', ...more });
  });
