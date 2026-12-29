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

export const test = base.extend<{ server: Server }>({
  server: [
    async ({ page }, use) => {
      const server = new Server();
      await page.clock.install({ time: new Date(at('14:10')) });
      await page.route('**/rooms/free?*', async (route) => {
        const minutes = new URL(route.request().url()).searchParams.get('minutes') ?? '';
        server.asked.push(minutes);
        await server.onRooms(minutes === '60' ? 60 : 30)(route);
      });
      await page.route('**/bookings', async (route) => {
        expect(route.request().method()).toBe('POST');
        server.bookings.push(route.request().postDataJSON());
        await server.onBooking(route);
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

export async function noViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** How far the page is wider than the screen. An emulated phone zooms out, so `innerWidth` would grow with the page. */
export const tooWide = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width;

/** The person has been in another app. */
export const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

/** One room is booked, and the person is back at the list. */
export async function haveBirch(page: Page, other = 'Maple') {
  await page.goto('/');
  await button(page, 'Book Birch').click();
  await button(page, 'Back to the free rooms').click();
  await expect(button(page, `Book ${other}`)).toBeVisible();
}
