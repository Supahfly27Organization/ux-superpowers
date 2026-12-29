import type { BrowserContext, Page } from '@playwright/test';
import { at, button, comeBack, expect, haveBirch, json, more, names, never, noConnection, outlast, result, rooms, status, waitInVain, type Server } from './support.ts';

type Reach = (page: Page, server: Server, context: BrowserContext) => Promise<void>;
const open = async (page: Page) => {
  await page.goto('/');
  await expect(button(page, 'Book Birch')).toBeVisible();
};
const book = async (page: Page, name = 'Birch') => button(page, `Book ${name}`).click();

/** How to get the app into each state of the prototype. The names are the addresses of the prototype. */
export const states: Record<string, Reach> = {
  default: open,
  'default-twelve': async (page, server) => {
    server.free[30] = [...server.free[30], ...more];
    await open(page);
    await expect(names(page)).toHaveCount(12);
  },
  // The person has left the question about Birch, and the booking would still run.
  'default-maybe': async (page, server, context) => {
    await states['error-maybe-yours']!(page, server, context);
    await button(page, 'Back to the free rooms').click();
    await expect(button(page, 'Book Alder')).toBeVisible();
  },
  'default-long-names': async (page, server) => {
    const named = (room: typeof rooms.birch, name: string) => ({ ...room, name });
    server.free[30] = [
      rooms.alder, named({ ...rooms.chestnut, seats: 24 }, 'Rhododendron and Wisteria Conference Room'),
      named(rooms.birch, 'Llanfairpwllgwyngyllgogerychwyrndrobwll'), named(rooms.willow, 'The Old Library on the Garden Side, Second Door on the Left'),
    ];
    await page.goto('/');
    await expect(names(page)).toHaveCount(4);
  },
  'default-60': async (page) => {
    await open(page);
    await page.getByText('60 minutes').click();
    await expect(button(page, 'Book Birch')).toHaveCount(0);
    await expect(button(page, 'Book Alder')).toBeVisible();
  },
  'default-yours': async (page) => {
    await open(page);
    await book(page);
    await button(page, 'Back to the free rooms').click();
    await expect(button(page, 'Book Alder')).toBeVisible();
  },
  loading: async (page, server) => {
    server.onRooms = () => never;
    await page.goto('/');
    await expect(page.getByRole('main').getByText('Looking for free rooms')).toBeVisible();
  },
  disabled: async (page, server) => {
    server.onBooking = never;
    await open(page);
    await book(page);
    await expect(button(page, 'Booking Birch')).toBeVisible();
  },
  'disabled-yours': async (page, server) => {
    await haveBirch(page);
    server.onBooking = never;
    await book(page, 'Maple');
    await expect(button(page, 'Booking Maple')).toBeVisible();
  },
  success: async (page) => {
    await open(page);
    await book(page);
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
  },
  'success-long-name': async (page) => {
    await open(page);
    await page.getByText('60 minutes').click();
    await book(page, 'Horse Chestnut');
    await expect(result(page, 'Booked Horse Chestnut Floor 1')).toBeVisible();
  },
  'success-no-end': async (page, server) => {
    server.onBooking = json(201, { id: 'b-1', roomId: 'r-204', start: at('14:10') });
    await open(page);
    await book(page);
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
  },
  empty: async (page, server) => {
    server.free = { 30: [], 60: [] };
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'No room is free for 30 minutes' })).toBeVisible();
  },
  'empty-60-and-30': async (page, server) => {
    server.free = { 30: [], 60: [] };
    await page.goto('/');
    await page.getByText('60 minutes').click();
    await expect(page.getByRole('heading', { name: 'No room is free for 60 minutes' })).toBeVisible();
  },
  'empty-60': async (page, server) => {
    server.free = { 30: [rooms.hazel, rooms.elm], 60: [] };
    await page.goto('/');
    await page.getByText('60 minutes').click();
    await expect(button(page, 'Show rooms for 30 minutes')).toBeVisible();
  },
  error: async (page, server) => {
    server.onBooking = async (route) => {
      server.take('r-204');
      await status(409)(route);
    };
    await open(page);
    await book(page);
    await expect(result(page, 'Birch was already taken')).toBeVisible();
  },
  'error-none-left': async (page, server) => {
    server.onBooking = async (route) => {
      server.free = { 30: [rooms.hazel, rooms.elm], 60: [] };
      await status(409)(route);
    };
    await open(page);
    await page.getByText('60 minutes').click();
    await book(page, 'Maple');
    await expect(result(page, 'Maple was already taken')).toBeVisible();
  },
  'error-checking': async (page, server) => {
    server.onBooking = never;
    await open(page);
    server.onRooms = () => never;
    await book(page);
    await waitInVain(page, server);
    await expect(result(page, 'No answer yet')).toBeVisible();
  },
  'error-checking-reload': async (page, server) => {
    server.onBooking = never;
    await open(page);
    await book(page);
    await expect.poll(() => server.bookings.length).toBe(1);
    server.onRooms = () => never;
    await page.reload();
    await expect(result(page, 'No answer yet')).toBeVisible();
  },
  'error-not-booked': async (page, server) => {
    server.onBooking = status(503);
    await open(page);
    await book(page);
    await outlast(page, button(page, 'Try Birch again'));
  },
  'error-maybe-yours': async (page, server) => {
    server.onBooking = async (route) => {
      server.take('r-204');
      await status(503)(route);
    };
    await open(page);
    await book(page);
    await expect(result(page, 'We do not know if Birch is yours')).toBeVisible();
  },
  'error-taken-again': async (page, server) => {
    server.onBooking = status(503);
    await open(page);
    await book(page);
    await outlast(page, button(page, 'Try Birch again'));
    server.onBooking = status(409);
    await button(page, 'Try Birch again').click();
    await expect(result(page, 'Birch was already taken, perhaps by you')).toBeVisible();
  },
  'error-unknown': async (page, server) => {
    server.onBooking = noConnection;
    await open(page);
    server.onRooms = () => noConnection;
    await book(page);
    await expect(result(page, 'We do not know if Birch is yours')).toBeVisible();
  },
  'error-unknown-device': async (page, server) => {
    server.onBooking = status(503);
    await open(page);
    server.onRooms = () => status(401);
    await book(page);
    await expect(result(page, 'We do not know if Birch is yours')).toBeVisible();
  },
  'error-unknown-yours': async (page, server) => {
    await haveBirch(page);
    server.onBooking = noConnection;
    server.onRooms = () => noConnection;
    await book(page, 'Maple');
    await expect(result(page, 'We do not know if Maple is yours')).toBeVisible();
  },
  'success-open-question': async (page, server, context) => {
    await states['error-unknown-yours']!(page, server, context);
    await button(page, 'Show Birch').click();
    await expect(button(page, 'Back to Maple')).toBeVisible();
  },
  'error-refused': async (page, server) => {
    server.onBooking = status(422);
    await open(page);
    await book(page);
    await expect(result(page, 'Birch was not booked')).toBeVisible();
  },
  'error-not-loaded': async (page, server) => {
    server.onRooms = () => status(500);
    await page.goto('/');
    await expect(result(page, 'The free rooms could not be loaded')).toBeVisible();
  },
  'permission-denied': async (page, server) => {
    server.onRooms = () => status(401);
    await page.goto('/');
    await expect(result(page, 'The server does not let you in')).toBeVisible();
  },
  'permission-denied-maybe': async (page, server, context) => {
    await states['default-maybe']!(page, server, context);
    server.onRooms = () => status(401);
    await button(page, 'Check again').click();
    await expect(result(page, 'Birch may be yours')).toBeVisible();
  },
  offline: async (page, _server, context) => {
    await open(page);
    await context.setOffline(true);
    await expect(result(page, 'No connection')).toBeVisible();
  },
  'offline-no-list': async (page, server, context) => {
    server.onRooms = () => async (route) => {
      await context.setOffline(true);
      await noConnection(route);
    };
    await page.goto('/');
    await expect(result(page, 'No connection')).toBeVisible();
  },
  'partial-data': async (page, server) => {
    const { seats: _seats, ...alder } = rooms.alder;
    const { freeUntil: _until, ...hazel } = rooms.hazel;
    const { floor: _floor, ...willow } = rooms.willow;
    server.free[30] = [alder, hazel, rooms.birch, willow];
    await open(page);
  },
  'after-end': async (page, server) => {
    await open(page);
    await book(page);
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
    server.free[30] = [...server.free[60], rooms.birch];
    await page.clock.fastForward('30:00');
    await expect(button(page, 'Book Birch')).toBeVisible();
  },
  'after-cancel': async (page, server) => {
    await haveBirch(page);
    server.cancelBirch();
    await comeBack(page);
    await expect(button(page, 'Book Birch')).toBeVisible();
  },
  'after-cancel-taken': async (page, server) => {
    await haveBirch(page);
    server.onBooking = async (route) => {
      server.take('r-205');
      server.cancelBirch();
      await status(409)(route);
    };
    await book(page, 'Maple');
    await expect(result(page, 'Maple was already taken')).toBeVisible();
    await expect(button(page, 'Book Birch')).toBeVisible();
  },
  'after-offline': async (page, _server, context) => {
    await states.offline!(page, _server, context);
    await context.setOffline(false);
    await expect(page.getByRole('heading', { name: 'The connection is back.' })).toBeVisible();
  },
};
