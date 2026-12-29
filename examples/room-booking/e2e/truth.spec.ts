import type { BrowserContext, Page } from '@playwright/test';
import { states } from './states.ts';
import {
  at, button, comeBack, expect, haveBirch, holdTime, json, names, never, noConnection, outlast, result, rooms, type Server, status, test,
} from './support.ts';

// What the app says after a booking without a certain answer, after a sign-in that has expired, and long after somebody has looked.

const outlook = 'Look in Outlook before you go in or book another room.';
const signIn = 'Your sign-in may have expired. Load the page again and sign in. On a phone, check too that you are on the company Wi-Fi.';
const denied = `The server does not let you in, so we could not look it up. ${outlook} ${signIn}`;
const deniedMaybe = `The server does not let you in. ${outlook} ${signIn}`;
const maybe = (page: Page) => page.getByRole('main').getByText('Birch may be yours. Look in Outlook.');
const isLoaded = async (page: Page, act: Promise<unknown>) => Promise.all([page.waitForEvent('load'), act]);

const bookButtons = (page: Page) => page.getByRole('button', { name: /^Book / });

/** The person is away, and asks for nothing when they are back. */
const returnAfter = async (page: Page, server: Server, time: string) => {
  const asked = server.asked.length;
  await page.clock.fastForward(time);
  await comeBack(page);
  await expect.poll(() => server.asked.length).toBeGreaterThan(asked);
};

for (const code of [401, 403]) {
  test(`the sign-in has expired when the person books (${code}): nobody says that nothing was booked`, { tag: '@AC-expired-yz6m' }, async ({ page, server }) => {
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    server.onBooking = status(code);
    server.onRooms = () => status(code);
    // Whatever stands there, also for a moment.
    await page.evaluate(() => {
      const seen: string[] = [];
      new MutationObserver(() => seen.push(document.body.innerText)).observe(document.body, { childList: true, subtree: true, characterData: true });
      Object.assign(window, { seen });
    });
    await button(page, 'Book Birch').click();
    const plate = result(page, 'We do not know if Birch is yours');
    await expect(plate).toBeFocused();
    await expect(plate).toHaveAccessibleDescription(denied);
    await expect(plate.getByRole('button')).toHaveText(['Load the page again']);
    await page.clock.runFor(30_000);
    await expect(plate).toBeFocused();
    const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen.join('\n'));
    expect(seen).toContain('We do not know');
    expect(seen).not.toMatch(/Nothing was booked|was not booked/);
    expect(server.bookings).toHaveLength(1);
  });
}

test('after the sign-in the app still knows what is booked and what is uncertain', { tag: '@AC-expired-return-ld2b' }, async ({ page, server }) => {
  await page.route('**/sign-in', (route) => route.fulfill({ contentType: 'text/html', body: '<a href="/">Sign in</a>' }));
  await page.goto('/');
  server.onBooking = json(201, { id: 'b-1', roomId: 'r-205', start: at('14:10'), end: at('14:40') });
  await button(page, 'Book Maple').click();
  server.take('r-205');
  await button(page, 'Back to the free rooms').click();
  await expect(names(page)).toHaveCount(6);
  const works = server.onRooms;
  server.onRooms = () => status(401);
  server.onBooking = async (route) => {
    server.take('r-204');
    await status(401)(route);
  };
  await button(page, 'Book Birch').click();
  const plate = result(page, 'We do not know if Birch is yours');
  await expect(plate).toHaveAccessibleDescription(denied);
  await isLoaded(page, page.goto('/sign-in'));
  server.onRooms = works;
  await isLoaded(page, page.getByText('Sign in').click());
  await expect(plate).toHaveAccessibleDescription(`The server did not confirm the booking, and at 14:10 Birch was no longer free for 30 minutes. ${outlook}`);
  await expect(plate).toBeFocused();
  await expect(page.getByText('You booked Maple until 14:40')).toBeVisible();
  expect(server.bookings).toHaveLength(2);
});

test('without a sign-in the app names the room that may be theirs, as long as its booking would run', { tag: '@AC-expired-retry-fis7' }, async ({ page, server, context }) => {
  await states['permission-denied-maybe']!(page, server, context);
  const plate = result(page, 'Birch may be yours');
  await expect(plate).toBeFocused();
  await expect(plate).toHaveAccessibleDescription(deniedMaybe);
  await expect(plate.getByRole('button')).toHaveText(['Load the page again']);
  await expect(maybe(page)).toHaveCount(0);
  await isLoaded(page, button(page, 'Load the page again').click());
  await expect(plate).toBeFocused();
  await page.clock.fastForward('30:00');
  await expect(result(page, 'The server does not let you in')).toHaveAccessibleDescription(signIn);
  await isLoaded(page, page.reload());
  await expect(result(page, 'The server does not let you in')).toBeFocused();
});

test('what may be yours stays in sight, whatever the person does', { tag: '@AC-answers-yrqo' }, async ({ page, server, context }) => {
  const works = server.onRooms;
  const booksMaple = server.onBooking;
  await states['default-maybe']!(page, server, context);
  await expect(maybe(page)).toBeVisible();
  await page.getByText('60 minutes').click();
  await expect(names(page)).toHaveCount(4);
  await expect(maybe(page)).toBeVisible();
  server.onRooms = () => status(500);
  await button(page, 'Check again').click();
  await expect(result(page, 'The free rooms could not be loaded')).toBeVisible();
  await expect(maybe(page)).toBeVisible();
  server.onRooms = works;
  await isLoaded(page, page.reload());
  await expect(names(page)).toHaveCount(6);
  await expect(maybe(page)).toBeVisible();
  await page.getByText('60 minutes').click();
  await expect(names(page)).toHaveCount(4);
  server.onBooking = booksMaple;
  await button(page, 'Book Maple').click();
  await expect(result(page, 'Booked Maple Floor 2')).toBeVisible();
  await button(page, 'Back to the free rooms').click();
  await expect(page.getByText('You booked Maple until 15:10')).toBeVisible();
  await expect(maybe(page)).toBeVisible();
  await page.clock.fastForward('29:00');
  await expect(maybe(page)).toBeVisible();
  await page.clock.fastForward('01:00');
  await expect(maybe(page)).toHaveCount(0);
  await expect(page.getByText('You booked Maple until 15:10')).toBeVisible();
});

for (const [way, look] of [['Check again', (page) => button(page, 'Check again').click()], ['60 minutes', (page) => page.getByText('60 minutes').click()], ['a short look at another app', comeBack]] as [string, (page: Page) => Promise<unknown>][]) {
  test(`a room that is free again is not "maybe yours" any more: ${way}`, { tag: '@AC-again-q5xi' }, async ({ page, server, context }) => {
    await states['default-maybe']!(page, server, context);
    await expect(maybe(page)).toBeVisible();
    await page.clock.runFor(11_000);
    server.cancelBirch();
    await look(page);
    await expect(maybe(page)).toHaveCount(0);
    if (way === '60 minutes') await page.getByText('30 minutes').click();
    await expect(button(page, 'Book Birch')).toBeVisible();
    await expect(button(page, 'Book Birch')).not.toHaveAttribute('aria-disabled');
    await expect(maybe(page)).toHaveCount(0);
  });
}

test('a list from the first ten seconds does not take "may be yours" away', async ({ page, server, context }) => {
  await holdTime(page);
  await states['default-maybe']!(page, server, context);
  await page.clock.runFor(8_000);
  server.cancelBirch();
  await button(page, 'Check again').click();
  await expect(button(page, 'Book Birch')).toBeVisible();
  await expect(maybe(page)).toBeVisible();
  await page.clock.runFor(4_000);
  await button(page, 'Check again').click();
  await expect(maybe(page)).toHaveCount(0);
  await expect(button(page, 'Book Birch')).toBeVisible();
});

test('a refused room that is gone is not offered again', { tag: '@AC-refused-gone-2hk3' }, async ({ page, server, context }) => {
  await states['error-refused']!(page, server, context);
  await button(page, 'Try Birch again').focus();
  server.take('r-204');
  await returnAfter(page, server, '02:00');
  await expect(names(page)).toHaveCount(6);
  const plate = result(page, 'Birch was not booked');
  await expect(plate).toHaveAccessibleDescription('The server refused the booking. Nothing was booked.');
  await expect(plate).toBeFocused();
  await expect(button(page, 'Try Birch again')).toHaveCount(0);
});

test('what is said about a lost room stays true', { tag: '@AC-since-rkpa' }, async ({ page, server }) => {
  await page.goto('/');
  server.onBooking = async (route) => {
    server.take('r-205');
    await status(409)(route);
  };
  await button(page, 'Book Maple').click();
  await expect(result(page, 'Maple was already taken')).toBeFocused();
  await returnAfter(page, server, '25:00');
  await expect(page.getByText('Free when checked at 14:35')).toBeVisible();
  await expect(result(page, 'Maple was already taken')).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/\bjust\b|\bnow\b(?<!Book a room now)/);
});

test('a room that was not booked is taken at a later look: perhaps by this person', { tag: '@AC-back-gone-i74k' }, async ({ page, server }) => {
  await page.goto('/');
  server.onBooking = never;
  await button(page, 'Book Birch').click();
  await outlast(page, result(page, 'Birch was not booked'));
  server.take('r-204');
  await returnAfter(page, server, '02:00');
  const plate = result(page, 'Birch was already taken, perhaps by you');
  await expect(plate).toBeFocused();
  await expect(plate).toHaveAccessibleDescription(`Your earlier try may have worked. ${outlook}`);
  await expect(button(page, 'Try Birch again')).toHaveCount(0);
  await expect(page.getByText('was not booked')).toHaveCount(0);
  await button(page, 'Back to the free rooms').click();
  await expect(maybe(page)).toBeVisible();
});

test.describe('a list that nobody asked for', () => {
  test('and that does not come changes nothing', { tag: '@AC-kept-fmzf' }, async ({ page, server, context }) => {
    const works = server.onBooking;
    await states['error-not-booked']!(page, server, context);
    const plate = result(page, 'Birch was not booked');
    await button(page, 'Book Alder').focus();
    server.onRooms = () => status(500);
    await returnAfter(page, server, '02:00');
    await expect(names(page)).toHaveCount(7);
    await expect(plate).toHaveAccessibleDescription(/was still free at 14:10\.$/);
    await expect(page.getByText('Free when checked at 14:10')).toBeVisible();
    await expect(button(page, 'Book Alder')).toBeFocused();
    await expect(page.getByText('could not be loaded')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('');
    server.onBooking = works;
    await button(page, 'Try Birch again').click();
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
  });

  test('and that is cut off by the connection turns everything off at once', async ({ page, server, context }) => {
    await states['error-refused']!(page, server, context);
    server.onRooms = () => never;
    await returnAfter(page, server, '02:00');
    await context.setOffline(true);
    await expect(result(page, 'No connection')).toBeFocused();
    await expect(button(page, 'Try Birch again')).toHaveCount(0);
    await expect(button(page, 'Book Birch')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByText('Checked at 14:10')).toBeVisible();
  });

  test('and that finds the sign-in expired says so', async ({ page, server, context }) => {
    await states['error-refused']!(page, server, context);
    server.onRooms = () => status(401);
    await returnAfter(page, server, '02:00');
    await expect(result(page, 'The server does not let you in')).toBeFocused();
  });

  test('is asked for again when a press on the plate has ended it, and the server refuses', async ({ page, server, context }) => {
    const works = server.onRooms;
    await states['error-refused']!(page, server, context);
    server.onRooms = () => never;
    await returnAfter(page, server, '02:00');
    server.onRooms = works;
    server.free[30] = [rooms.birch, rooms.maple];
    await button(page, 'Try Birch again').click();
    await expect(names(page)).toHaveCount(2);
    await expect(result(page, 'Birch was not booked')).toBeVisible();
    await expect(page.getByText('Free when checked at 14:10')).toHaveCount(0);
  });
});

test('who comes back within a minute learns that a room that may be theirs is free', async ({ page, server }) => {
  await haveBirch(page);
  server.onBooking = async (route) => {
    server.take('r-205');
    await status(503)(route);
  };
  await button(page, 'Book Maple').click();
  await expect(result(page, 'We do not know if Maple is yours')).toBeVisible();
  await button(page, 'Back to the free rooms').click();
  const line = page.getByText('Maple may be yours. Look in Outlook.');
  await expect(line).toBeVisible();
  await page.clock.runFor(12_000);
  server.free[30] = [...server.free[30], rooms.maple];
  await comeBack(page);
  await expect(button(page, 'Book Maple')).toBeVisible();
  await expect(line).toHaveCount(0);
  await expect(page.getByText('You booked Birch until 14:40')).toBeVisible();
});

test.describe('a room whose next meeting is near', () => {
  const nearly = (page: Page) => result(page, 'We do not know if Hazel is yours');
  /** Hazel is free until 14:45. From 14:16 on, that is less than 30 minutes, and the server does not list it. */
  const isTooLate = (server: Server) => server.take('r-102');

  for (const [way, press] of [
    ['a press on an old list', async (page, server) => {
      await page.clock.fastForward('10:00');
      isTooLate(server);
      server.onBooking = status(503);
      await button(page, 'Book Hazel').click();
    }],
    ['a connection that comes back later', async (page, server, context) => {
      const works = server.onRooms;
      server.onBooking = async (route) => {
        await context.setOffline(true);
        await noConnection(route);
      };
      server.onRooms = () => noConnection;
      await button(page, 'Book Hazel').click();
      await expect(nearly(page)).toHaveAccessibleDescription(/^We could not look up if Hazel is still free/);
      await page.clock.fastForward('10:00');
      isTooLate(server);
      server.onRooms = works;
      await context.setOffline(false);
    }],
  ] as [string, (page: Page, server: Server, context: BrowserContext) => Promise<void>][]) {
    test(`is looked up once, and the way back is open: ${way}`, { tag: '@AC-near-w7kd' }, async ({ page, server, context }) => {
      await page.goto('/');
      await expect(names(page)).toHaveCount(7);
      await press(page, server, context);
      await expect(nearly(page)).toHaveAccessibleDescription(`The server did not confirm the booking, and at 14:20 Hazel was no longer free for 30 minutes. ${outlook}`);
      await expect(nearly(page)).toBeFocused();
      const asked = server.asked.length;
      await page.clock.runFor(25_000);
      expect(server.asked).toHaveLength(asked);
      await button(page, 'Back to the free rooms').click();
      await expect(names(page)).toHaveCount(6);
      await expect(page.getByText('Hazel may be yours. Look in Outlook.')).toBeVisible();
      await expect(button(page, 'Book Birch')).toBeVisible();
    });
  }

  test('was not booked, and the time at which it was free stays', { tag: '@AC-near-w7kd' }, async ({ page, server }) => {
    await page.goto('/');
    server.onBooking = never;
    await button(page, 'Book Hazel').click();
    const plate = result(page, 'Hazel was not booked');
    await outlast(page, plate);
    isTooLate(server);
    await returnAfter(page, server, '10:00');
    await expect(names(page)).toHaveCount(6);
    await expect(page.getByText('Free when checked at 14:20')).toBeVisible();
    await expect(plate).toHaveAccessibleDescription('The server did not confirm the booking, and the room was still free at 14:10.');
    await expect(button(page, 'Try Hazel again')).toHaveCount(0);
  });

  test('is free for 30 minutes, but not for 60: it was not booked', { tag: '@AC-near-w7kd' }, async ({ page, server }) => {
    await page.goto('/');
    await page.getByText('60 minutes').click();
    await expect(names(page)).toHaveCount(4);
    server.free[60] = server.free[60].filter(({ id }) => id !== 'r-101');
    server.onBooking = status(503);
    await button(page, 'Book Alder').click();
    await expect(result(page, 'No answer yet')).toBeVisible();
    const plate = result(page, 'Alder was not booked');
    await outlast(page, plate);
    await expect(plate).toHaveAccessibleDescription('The server did not confirm the booking, and the room was still free at 14:10.');
    await expect(button(page, 'Try Alder again')).toHaveCount(0);
    await expect(names(page)).toHaveCount(3);
  });
});

test('who comes back to an open question does not wait for the next look', async ({ page, server, context }) => {
  const works = server.onRooms;
  await states['error-unknown']!(page, server, context);
  await page.clock.runFor(2_000);
  server.onRooms = works;
  server.take('r-204');
  await comeBack(page);
  await expect(result(page, 'We do not know if Birch is yours')).toHaveAccessibleDescription(/Birch was no longer free for 30 minutes/);
});

test('an open question ends with the time of its booking, on a window that nobody touches', async ({ page, server, context }) => {
  await states['error-maybe-yours']!(page, server, context);
  await page.clock.runFor('29:00');
  await expect(result(page, 'We do not know if Birch is yours')).toBeVisible();
  await page.clock.runFor('01:00');
  await expect(names(page)).toHaveCount(6);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByText('Birch')).toHaveCount(0);
});

test.describe('the server has said that somebody else was faster', () => {
  const beTaken = async (page: Page, server: Server) => {
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    server.onBooking = async (route) => {
      server.take('r-204');
      await status(409)(route);
    };
  };

  test('and that is not forgotten with a reload before the next list', async ({ page, server }) => {
    await beTaken(page, server);
    const works = server.onRooms;
    server.onRooms = () => never;
    const asked = server.asked.length;
    await button(page, 'Book Birch').click();
    await expect.poll(() => server.asked.length).toBeGreaterThan(asked);
    server.onRooms = works;
    await isLoaded(page, page.reload());
    const plate = result(page, 'Birch was already taken');
    await expect(plate).toBeFocused();
    await expect(plate).toHaveAccessibleDescription('Somebody else was faster. Nothing was booked.');
    await expect(names(page)).toHaveCount(6);
  });

  test('and then does not let the person in: both are said, one after the other', async ({ page, server }) => {
    await beTaken(page, server);
    const works = server.onRooms;
    server.onRooms = () => status(401);
    await button(page, 'Book Birch').click();
    await expect(result(page, 'The server does not let you in')).toHaveAccessibleDescription(signIn);
    await expect(bookButtons(page)).toHaveCount(0);
    server.onRooms = works;
    await isLoaded(page, button(page, 'Load the page again').click());
    await expect(result(page, 'Birch was already taken')).toBeFocused();
    await expect(names(page)).toHaveCount(6);
  });
});

test('that a booking is gone is read out, also when the next list does not come', async ({ page, server }) => {
  await haveBirch(page);
  await page.clock.runFor(2_000);
  const works = server.onRooms;
  server.cancelBirch();
  let answers = 0;
  server.onRooms = (minutes) => (answers++ === 0 ? works(minutes) : status(500));
  await comeBack(page);
  await expect(page.getByRole('main').getByText('Birch is no longer booked for you.')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Birch is no longer booked for you.');
});

test('without a connection, the list is still there after a look at the sign', async ({ page, server, context }) => {
  await haveBirch(page);
  const works = server.onRooms;
  server.onRooms = () => noConnection;
  await context.setOffline(true);
  await expect(result(page, 'No connection')).toBeVisible();
  await button(page, 'Show Birch').click();
  await button(page, 'Back to the free rooms').click();
  await expect(result(page, 'No connection')).toHaveAccessibleDescription(/These rooms were free at 14:10/);
  await expect(names(page)).toHaveCount(6);
  await expect(button(page, 'Book Maple')).toHaveAttribute('aria-disabled', 'true');
  server.onRooms = works;
  await context.setOffline(false);
  await expect(result(page, 'The connection is back.')).toBeVisible();
  await expect(button(page, 'Book Maple')).not.toHaveAttribute('aria-disabled');
});
