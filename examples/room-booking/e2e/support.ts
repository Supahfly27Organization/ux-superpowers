import { AxeBuilder } from '@axe-core/playwright';
import { test as base, expect, type Locator, type Page, type Route } from '@playwright/test';

/** What the server sends for a room. Every part can be missing in a test. */
export interface WireRoom {
  id?: string;
  name?: string;
  floor?: number;
  seats?: number;
  freeUntil?: string;
}

/** A time on the day of the test data, 11 January 2027 in Berlin. */
export const at = (time: string) => `2027-01-11T${time}:00+01:00`;
const room = (id: string, name: string, floor: number, seats: number, until: string): WireRoom => ({ id, name, floor, seats, freeUntil: at(until) });

export const rooms = {
  alder: room('r-101', 'Alder', 1, 4, '15:30'),
  hazel: room('r-102', 'Hazel', 1, 2, '14:45'),
  chestnut: room('r-103', 'Horse Chestnut', 1, 10, '16:00'),
  birch: room('r-204', 'Birch', 2, 6, '15:00'),
  maple: room('r-205', 'Maple', 2, 12, '18:00'),
  elm: room('r-301', 'Elm', 3, 4, '14:50'),
  willow: room('r-302', 'Weeping Willow', 3, 8, '17:00'),
};
/** Five more, for a list that is as long as it gets. */
export const more = [
  room('r-104', 'Juniper', 1, 6, '17:30'),
  room('r-206', 'Rowan', 2, 4, '14:55'),
  room('r-207', 'Sycamore', 2, 8, '15:15'),
  room('r-303', 'Larch', 3, 16, '19:00'),
  room('r-304', 'Spruce', 3, 2, '16:30'),
];
// Not in the order of the screen, because the app has to sort them.
const all = [rooms.willow, rooms.maple, rooms.birch, rooms.chestnut, rooms.hazel, rooms.elm, rooms.alder];

export const json = (status: number, body: unknown) => (route: Route) => route.fulfill({ status, json: body });
export const status = (code: number) => (route: Route) => route.fulfill({ status: code });
export const later = (milliseconds: number, answer: Answer): Answer => async (route) => {
  await new Promise((done) => setTimeout(done, milliseconds));
  await answer(route);
};
/** The request arrives and nothing comes back. */
export const never: Answer = async () => {};
export const noConnection: Answer = (route) => route.abort('internetdisconnected');
type Answer = (route: Route) => Promise<void>;

/** The server of the test: what is free, and how it answers. */
export class Server {
  free: { 30: WireRoom[]; 60: WireRoom[] } = { 30: all, 60: [rooms.maple, rooms.willow, rooms.alder, rooms.chestnut] };
  /** How often each length was asked for, in order. */
  asked: string[] = [];
  /** What was booked, in order. */
  bookings: unknown[] = [];
  /** What became of each request, by its number: nothing comes back, or an answer is on its way. */
  handled = new Map<string, 'silent' | 'answered'>();
  /** The test itself keeps the answers back, and time passes all the same. */
  isHolding = false;
  onRooms: (minutes: 30 | 60) => Answer = (minutes) => json(200, this.free[minutes]);
  onBooking: Answer = (route) => {
    const { roomId, minutes } = route.request().postDataJSON() as { roomId: string; minutes: number };
    this.take(roomId);
    return json(201, { id: 'b-1', roomId, start: at('14:10'), end: at(minutes === 60 ? '15:10' : '14:40') })(route);
  };

  /** Birch is cancelled in Outlook. It is free until 15:00, so not for 60 minutes. */
  cancelBirch() {
    this.free = { ...this.free, 30: [...this.free[30], rooms.birch] };
  }

  take(id: string | undefined) {
    this.free = { 30: this.free[30].filter((one) => one.id !== id), 60: this.free[60].filter((one) => one.id !== id) };
  }
}

/** Runs in the page before the app: it knows the requests that have no answer yet. */
function countRequests() {
  // New with each load of the page. The clock would not do: it can stand still.
  const load = crypto.randomUUID();
  const open = new Set<string>();
  Object.assign(window, { openRequests: open });
  const real = window.fetch;
  // A turn of the page that does not depend on its clock, which the test holds.
  const turn = () => new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => done();
    port2.postMessage(undefined);
  });
  let count = 0;
  window.fetch = async (address, init) => {
    count += 1;
    const number = `${load} ${count}`;
    open.add(number);
    try {
      const response = await real(address, { ...init, headers: { ...init?.headers, 'x-number': number } });
      // The whole answer is here before the app reads it.
      await response.clone().arrayBuffer().catch(() => undefined);
      return response;
    } finally {
      // The app reads it, draws, and may ask again.
      void (async () => {
        for (let i = 0; i < 6; i += 1) await turn();
        open.delete(number);
      })();
    }
  };
}

/** Every answer that is on its way has arrived, and the app has drawn it. Requests that get no answer do not count. */
export async function settled(page: Page, server: Server) {
  const until = performance.now() + 5_000;
  for (;;) {
    const open = await page.evaluate(() => [...((window as unknown as { openRequests?: Set<string> }).openRequests ?? [])]);
    if (server.isHolding || open.every((number) => server.handled.get(number) === 'silent') || performance.now() > until) return;
    await new Promise((done) => setTimeout(done, 10));
  }
}

/**
 * The clock of the page can jump ten seconds in a moment. If an answer is on its way, the app then gives up waiting for it, and what the
 * test sees depends on the speed of the computer. So time passes only when nothing is on its way, but for requests that get no answer.
 */
function waitBeforeTimePasses(page: Page, server: Server) {
  const { clock } = page;
  const [runFor, fastForward, pauseAt] = [clock.runFor.bind(clock), clock.fastForward.bind(clock), clock.pauseAt.bind(clock)];
  clock.runFor = async (ticks) => {
    let rest = typeof ticks === 'number' ? ticks : ticks.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) * 1_000;
    // The app can ask in between. No step is as long as its patience.
    const step = rest > 60_000 ? 5_000 : 1_000;
    for (; rest > 0; rest -= step) {
      await settled(page, server);
      await runFor(Math.min(rest, step));
    }
  };
  clock.fastForward = async (ticks) => {
    await settled(page, server);
    await fastForward(ticks);
  };
  clock.pauseAt = async (time) => {
    await settled(page, server);
    await pauseAt(time);
  };
}

/** Time passes only when the test says so. For what has to happen within some seconds, also on a slow computer. It is 14:11. */
export const holdTime = (page: Page) => page.clock.pauseAt(new Date(at('14:11')));

export const test = base.extend<{ server: Server }>({
  server: [
    async ({ page }, use) => {
      const server = new Server();
      await page.clock.install({ time: new Date(at('14:10')) });
      await page.addInitScript(countRequests);
      waitBeforeTimePasses(page, server);
      /** Answers, and notes if anything comes back at all. */
      const handle = async (route: Route, answer: Answer) => {
        let isAnswered = false;
        const noted = new Proxy(route, {
          get: (target, name) => {
            const value: unknown = Reflect.get(target, name, target);
            if (typeof value !== 'function') return value;
            return (...values: unknown[]) => {
              if (name === 'fulfill' || name === 'abort') isAnswered = true;
              return value.apply(target, values) as unknown;
            };
          },
        });
        try {
          await answer(noted);
        } finally {
          server.handled.set(route.request().headers()['x-number'] ?? '', isAnswered ? 'answered' : 'silent');
        }
      };
      await page.route('**/rooms/free?*', async (route) => {
        const minutes = new URL(route.request().url()).searchParams.get('minutes') ?? '';
        server.asked.push(minutes);
        await handle(route, server.onRooms(minutes === '60' ? 60 : 30));
      });
      await page.route('**/bookings', async (route) => {
        expect(route.request().method()).toBe('POST');
        server.bookings.push(route.request().postDataJSON());
        await handle(route, (one) => server.onBooking(one));
      });
      await use(server);
    },
    { auto: true },
  ],
});
export { expect };

export const names = (page: Page) => page.getByRole('heading', { level: 3 });
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
/** The plate or the sign: what happened. */
export const result = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** The ten seconds without an answer, after the request has reached the server. */
export async function waitInVain(page: Page, server: Server, bookings = 1) {
  await expect.poll(() => server.bookings.length).toBe(bookings);
  await page.clock.runFor(10_500);
}

/** The app looks every two seconds, until ten have passed since the press. Only then it says that nothing was booked. */
export async function outlast(page: Page, plate: Locator) {
  await expect(async () => {
    await page.clock.runFor(2_000);
    await expect(plate).toBeVisible({ timeout: 200 });
  }).toPass();
}

/** The widest typefaces that a device may have. */
export const wideFont = ':root { --type-text: Verdana, "DejaVu Sans"; --type-sign: Verdana, "DejaVu Sans" }';

/** What the app gets on many computers with Linux, about a fifth wider than on Windows. Verdana and Arial are as wide. */
export const linuxFont = ':root { --type-text: "DejaVu Sans", Verdana; --type-sign: "Liberation Sans", Arial }';

export async function noViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** How far the page is wider than the screen. An emulated phone zooms out, so `innerWidth` would grow with the page. */
export const tooWide = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width;

/** The person has been in another app. */
export const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

/** The browser tab forgets what the app has kept. */
export const forget = (page: Page) => page.evaluate(() => sessionStorage.clear());

/** One room is booked, and the person is back at the list. */
export async function haveBirch(page: Page, other = 'Maple') {
  await page.goto('/');
  await button(page, 'Book Birch').click();
  await button(page, 'Back to the free rooms').click();
  await expect(button(page, `Book ${other}`)).toBeVisible();
}
