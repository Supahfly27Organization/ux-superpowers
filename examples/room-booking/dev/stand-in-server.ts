import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

// STAND-IN, not the real server. It answers the two requests of openapi.json with made-up rooms, so that the app can be tried
// with "npm run dev". Vite loads it only for the development server, never for the build.
//
// The address of the page chooses the case: http://localhost:5173/?case=taken. Opening the address again starts afresh, loading the page
// again does not: what has been booked stays booked, and somebody whose sign-in had expired is signed in.

const cases = {
  '': 'All goes well',
  taken: 'Book a room: somebody else was faster',
  'taken-all': 'Book a room: somebody else was faster, and nothing else is free. With 60 minutes, two are free for 30',
  none: 'No room is free',
  'none-60': 'Choose 60 minutes: no room is free for that long',
  slow: 'Every answer takes three seconds',
  'no-answer': 'Book a room and wait 10 seconds: no answer, and the room is still free',
  'no-answer-taken': 'Book a room and wait 10 seconds: no answer, and the room is taken, perhaps by you',
  'no-answer-twice': 'As no-answer. Then try the room again: it is taken, perhaps by your first try',
  'quick-failure': 'Book a room: a proxy says 502 at once, but the server books the room three seconds later. It is taken, perhaps by you',
  cancelled: 'Book a room, wait five seconds, look at another tab and come back: the booking was cancelled in Outlook',
  reload: 'Book a room and load the page again within five seconds: the room is taken, perhaps by you',
  'no-answer-signed-out': 'Book a room and wait 10 seconds: no answer, and the sign-in has expired meanwhile',
  'second-room': 'Book a room, go back and book a second one: nobody knows if you have it. Look at the first one meanwhile',
  'no-connection': 'Book a room: the connection breaks, and is back after 20 seconds',
  refused: 'Book a room: the server refuses',
  'signed-out': 'Book a room: the sign-in has expired, but the server has booked it. "Load the page again" signs in',
  'signed-out-at-once': 'The sign-in has expired. "Load the page again" signs in',
  'booked-not-loaded': 'Book a room and go back: your room stays in sight, but the free rooms cannot be loaded',
  'not-loaded': 'The free rooms cannot be loaded. "Try again" works',
  'long-names': 'Three rooms have a really long name, one of them without a space. The second booking is refused',
  partial: 'Some details are missing. Book a room: the answer has no end time',
  'short-booking': 'Book a room: the booking ends after 20 seconds',
} as const;
type Case = keyof typeof cases;

const MINUTE = 60_000;
/** For a browser that does not say that it loads a page again. */
const SAME = 20_000;
/** Each room is free for this many minutes, counted from the moment in which the page was opened. */
const rooms = [
  { id: 'r-101', name: 'Alder', floor: 1, seats: 4, free: 80 },
  { id: 'r-102', name: 'Hazel', floor: 1, seats: 2, free: 45 },
  { id: 'r-103', name: 'Horse Chestnut', floor: 1, seats: 10, free: 110 },
  { id: 'r-204', name: 'Birch', floor: 2, seats: 6, free: 50 },
  { id: 'r-205', name: 'Maple', floor: 2, seats: 12, free: 230 },
  { id: 'r-301', name: 'Elm', floor: 3, seats: 4, free: 40 },
  { id: 'r-302', name: 'Weeping Willow', floor: 3, seats: 8, free: 170 },
];

const longNames: Record<string, string> = {
  'r-102': 'Rhododendron and Wisteria Conference Room',
  'r-204': 'Llanfairpwllgwyngyllgogerychwyrndrobwll',
  'r-302': 'The Old Library on the Garden Side, Second Door on the Left',
};

/** What has happened since the page was opened. */
interface Visit {
  name: Case;
  opened: number;
  taken: string[];
  bookings: number;
  /** Until then, no request gets through. */
  brokenUntil: number;
  /** Whatever the browser says, a page that is loaded until then is still the same visit. */
  sameUntil: number;
  isSignedOut: boolean;
}
const startVisit = (name: Case): Visit => ({ name, opened: Date.now(), taken: [], bookings: 0, brokenUntil: 0, sameUntil: 0, isSignedOut: false });

export function standInServer(): Plugin {
  const visits = new Map<Case, Visit>();
  const visitOf = (name: Case) => {
    const visit = visits.get(name) ?? startVisit(name);
    visits.set(name, visit);
    return visit;
  };
  /** The page is loaded. */
  const open = (name: Case, isAgain: boolean) => {
    const visit = visitOf(name);
    if (isAgain || visit.sameUntil >= Date.now()) {
      visit.isSignedOut = false;
      return;
    }
    visits.set(name, startVisit(name));
    if (name === 'signed-out-at-once') Object.assign(visitOf(name), { isSignedOut: true, sameUntil: Date.now() + SAME });
  };
  return {
    name: 'stand-in-server',
    apply: 'serve',
    // Who opens an address starts afresh: the browser tab forgets the bookings of another case. A page that is loaded again keeps them.
    transformIndexHtml: () => [{ tag: 'script', injectTo: 'head-prepend', children: "if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') sessionStorage.clear();" }],
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://stand-in');
        if (url.pathname === '/rooms/free') return void answerRooms(visitOf(caseOf(request.headers.referer)), url, request, response);
        if (url.pathname === '/bookings' && request.method === 'POST') return void answerBooking(visitOf(caseOf(request.headers.referer)), request, response);
        if (url.pathname === '/') open(caseOf(url.href), /max-age=0|no-cache/.test(request.headers['cache-control'] ?? ''));
        next();
      });
      const printUrls = server.printUrls.bind(server);
      server.printUrls = () => {
        printUrls();
        const address = server.resolvedUrls?.local[0] ?? '/';
        const lines = Object.entries(cases).map(([name, what]) => `  ${`${address}${name && `?case=${name}`}`.padEnd(address.length + 30)}  ${what}`);
        server.config.logger.info(`\n  STAND-IN for the server, with made-up rooms. The address chooses the case:\n\n${lines.join('\n')}\n`);
      };
    },
  };
}

/** The app knows nothing of the cases. The browser names the page in the header Referer. */
function caseOf(address: string | undefined): Case {
  const name = address ? new URL(address).searchParams.get('case') ?? '' : '';
  return name in cases ? (name as Case) : '';
}

async function answerRooms(visit: Visit, url: URL, request: IncomingMessage, response: ServerResponse) {
  if (visit.brokenUntil > Date.now()) return void request.socket.destroy();
  if (visit.isSignedOut) return send(response, 401);
  if (visit.name === 'slow') await pause(3_000);
  if (visit.name === 'booked-not-loaded' && visit.bookings > 0) return send(response, 500);
  // Not only the first request: in development, React asks twice.
  if (visit.name === 'not-loaded' && Date.now() - visit.opened < 1_500) return send(response, 500);
  const minutes = Number(url.searchParams.get('minutes'));
  send(response, 200, freeRooms(visit, minutes));
}

function freeRooms(visit: Visit, minutes: number) {
  const { name, taken, opened } = visit;
  if (name === 'none' || (name === 'none-60' && minutes === 60)) return [];
  if (name === 'taken-all' && visit.bookings > 0) return minutes === 60 ? [] : wire(visit).filter(({ id }) => id === 'r-102' || id === 'r-301');
  const end = Date.now() + minutes * MINUTE;
  const isFree = ({ id }: { id: string }) => !taken.includes(id) && rooms.some((room) => room.id === id && opened + room.free * MINUTE >= end);
  return wire(visit).filter(isFree);
}

/** The rooms in the form of openapi.json. In the case "partial", three of them lack a detail, and in "long-names" three have another name. */
function wire({ name, opened }: Visit) {
  return rooms.map(({ free, ...room }) => {
    const whole = { ...room, name: (name === 'long-names' && longNames[room.id]) || room.name, freeUntil: new Date(opened + free * MINUTE).toISOString() };
    if (name !== 'partial') return whole;
    const missing = { 'r-101': 'seats', 'r-102': 'freeUntil', 'r-302': 'floor' }[room.id];
    return Object.fromEntries(Object.entries(whole).filter(([key]) => key !== missing)) as typeof whole;
  });
}

async function answerBooking(visit: Visit, request: IncomingMessage, response: ServerResponse) {
  let text = '';
  for await (const part of request) text += part;
  const { roomId, minutes } = JSON.parse(text) as { roomId: string; minutes: number };
  // Chrome sends a request again by itself when an open connection breaks.
  if (visit.brokenUntil > Date.now()) return void request.socket.destroy();
  if (visit.isSignedOut) return send(response, 401);
  visit.bookings += 1;
  const isFirst = visit.bookings === 1;
  await pause(visit.name === 'slow' ? 3_000 : 600);
  switch (visit.name) {
    case 'taken':
    case 'taken-all':
      visit.taken.push(roomId);
      return send(response, 409);
    case 'refused':
      return send(response, 400);
    case 'long-names':
      if (isFirst) break;
      return send(response, 400);
    case 'signed-out':
      if (!isFirst) break;
      visit.taken.push(roomId);
      Object.assign(visit, { isSignedOut: true, sameUntil: Date.now() + SAME });
      return send(response, 401);
    case 'no-answer':
      if (isFirst) return;
      break;
    case 'quick-failure':
      setTimeout(() => visit.taken.push(roomId), 3_000);
      return send(response, 502);
    case 'reload':
      visit.taken.push(roomId);
      visit.sameUntil = Date.now() + SAME;
      await pause(5_000);
      break;
    case 'no-answer-signed-out':
      if (!isFirst) break;
      Object.assign(visit, { isSignedOut: true, sameUntil: Date.now() + SAME });
      return;
    case 'second-room':
      if (isFirst) break;
      visit.brokenUntil = Date.now() + 60_000;
      return void request.socket.destroy();
    case 'no-answer-taken':
      visit.taken.push(roomId);
      return;
    case 'no-answer-twice':
      if (isFirst) return;
      return send(response, 409);
    case 'no-connection':
      if (!isFirst) break;
      visit.brokenUntil = Date.now() + 20_000;
      return void request.socket.destroy();
  }
  visit.taken.push(roomId);
  if (visit.name === 'cancelled') setTimeout(() => { visit.taken = visit.taken.filter((id) => id !== roomId); }, 5_000);
  const start = Date.now();
  const end = start + (visit.name === 'short-booking' ? 20_000 : minutes * MINUTE);
  send(response, 201, {
    id: `b-${visit.bookings}`, roomId, start: new Date(start).toISOString(), ...(visit.name !== 'partial' && { end: new Date(end).toISOString() }),
  });
}

function send(response: ServerResponse, status: number, body?: unknown) {
  response.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json' });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

const pause = (milliseconds: number) => new Promise((done) => setTimeout(done, milliseconds));
