import type { BrowserContext, Locator, Page, Route } from '@playwright/test';
import { states } from './states.ts';
import {
  at, button, comeBack, expect, forget, haveBirch, holdTime, json, later, names, never, noConnection, outlast, result, rooms, type Server, settled, status, test, tooWide, waitInVain, wideFont,
} from './support.ts';

const focusRing = (page: Page) =>
  page.evaluate(() => {
    const ring = document.activeElement?.matches('input') ? document.activeElement.nextElementSibling : document.activeElement;
    return ring ? getComputedStyle(ring).outlineWidth : 'nothing has the focus';
  });

test('the whole way works with the keyboard', async ({ page, server }) => {
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: '30 minutes' })).toBeFocused();
  expect(await focusRing(page)).toBe('3px');
  await page.keyboard.press('ArrowRight');
  await expect(names(page)).toHaveCount(4);
  await expect(page.getByRole('radio', { name: '60 minutes' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Check again')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => server.asked.length).toBe(3);
  await expect(names(page)).toHaveCount(4);
  await expect(button(page, 'Check again')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Book Alder')).toBeFocused();
  expect(await focusRing(page)).toBe('3px');
  await page.keyboard.press('Space');
  await expect(result(page, 'Booked Alder Floor 1')).toBeFocused();
  expect(await focusRing(page)).toBe('3px');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Book a room now' })).toBeFocused();
  await expect(page.getByRole('radio', { name: '60 minutes' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Show Alder')).toBeFocused();
  expect(await focusRing(page)).toBe('3px');
});

test('every group and every control says what it is', async ({ page, server }) => {
  await haveBirch(page);
  await expect(page.getByRole('main')).toMatchAriaSnapshot(`
    - main:
      - heading "Book a room now" [level=1]
      - region "Your booking, Birch":
        - paragraph: You booked Birch until 14:40
        - button "Show Birch"
      - group "For how long?":
        - radio "30 minutes" [checked]
        - radio "60 minutes"
      - paragraph: Free when checked at 14:10
      - button "Check again"
      - region "Floor 1":
        - heading [level=2]
        - list:
          - listitem:
            - heading "Alder" [level=3]
            - button "Book Alder"
          - listitem:
            - heading "Hazel" [level=3]
            - button "Book Hazel"
          - listitem:
            - heading "Horse Chestnut" [level=3]
            - button "Book Horse Chestnut"
      - region "Floor 2"
      - region "Floor 3"
  `);
  server.onBooking = status(400);
  await button(page, 'Book Maple').click();
  await expect(page.getByRole('main')).toMatchAriaSnapshot(`
    - region "Maple was not booked":
      - heading "Maple was not booked" [level=2]
      - button "Try Maple again"
    - group "For how long?"
  `);
  await button(page, 'Show Birch').click();
  await expect(page.getByRole('main')).toMatchAriaSnapshot(`
    - main:
      - region "Booked Birch Floor 2":
        - heading "Booked Birch Floor 2" [level=1]
        - paragraph
      - paragraph: Wrong room? Cancel it in Outlook.
      - button "Back to the free rooms"
  `);
});

test('two bookings have a line each, and nobody who has a room reads that they have none', async ({ page, server }) => {
  await page.goto('/');
  await button(page, 'Book Birch').click();
  await button(page, 'Back to the free rooms').click();
  await button(page, 'Book Maple').click();
  await button(page, 'Back to the free rooms').click();
  await expect(page.getByRole('region', { name: 'Your booking, Birch' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your booking, Maple' })).toBeVisible();
  server.onBooking = status(409);
  await button(page, 'Book Elm').click();
  await expect(result(page, 'Elm was already taken')).toHaveAccessibleDescription('Somebody else was faster.');
});

test('a booking that ends while the list is open is said, and the focus is not lost', async ({ page, server }) => {
  await states['default-yours']!(page, server, page.context());
  await button(page, 'Show Birch').focus();
  const row = () => button(page, 'Book Alder').boundingBox();
  const before = await row();
  await page.clock.fastForward('30:00');
  await expect(page.getByRole('status')).toHaveText('Your booking of Birch has ended.');
  await expect(page.getByRole('heading', { name: 'Book a room now' })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Your booking, Birch' })).toHaveCount(0);
  expect(await row()).toEqual(before);
});

test('somebody was faster, and the fresh list does not come: the last one stays, with its own time', async ({ page, server }) => {
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  server.onRooms = () => status(500);
  server.onBooking = status(409);
  await page.clock.setSystemTime(new Date(at('14:13')));
  await button(page, 'Book Birch').click();
  await expect(result(page, 'Birch was already taken')).toBeVisible();
  await expect(names(page)).toHaveCount(6);
  await expect(page.getByText('Free when checked at 14:10')).toBeVisible();
});

test('a list without a single usable room is a failure, not an empty list', async ({ page, server }) => {
  server.onRooms = () => json(200, [{ room: 'Birch' }]);
  await page.goto('/');
  await expect(result(page, 'The free rooms could not be loaded')).toBeVisible();
});

test('a server that never sends the list is given up after ten seconds', async ({ page, server }) => {
  server.onRooms = () => never;
  await page.goto('/');
  await expect.poll(() => server.asked.length).toBe(1);
  await page.clock.runFor(10_500);
  await expect(result(page, 'The free rooms could not be loaded')).toBeVisible();
});

test('any answer but 201 is no confirmation', async ({ page, server }) => {
  server.onBooking = json(200, { id: 'b-1', roomId: 'r-204', start: at('14:10'), end: at('14:40') });
  await page.goto('/');
  await button(page, 'Book Birch').click();
  await outlast(page, result(page, 'Birch was not booked'));
});

test('the app looks again by itself while nobody knows if a booking worked', async ({ page, server }) => {
  const works = server.onRooms;
  await states['error-unknown']!(page, server, page.context());
  server.onRooms = works;
  server.take('r-204');
  await page.clock.runFor(10_500);
  await expect(result(page, 'We do not know if Birch is yours')).toHaveAccessibleDescription(/was no longer free for/);
  expect(server.bookings).toHaveLength(1);
});

test('a connection that is reported before it works is tried again', async ({ page, server, context }) => {
  const works = server.onRooms;
  await states['offline-no-list']!(page, server, context);
  let failures = 0;
  server.onRooms = (minutes) => (failures++ < 2 ? noConnection : works(minutes));
  await context.setOffline(false);
  await expect.poll(() => failures).toBe(1);
  await page.clock.runFor(2_000);
  await expect.poll(() => failures).toBe(2);
  await page.clock.runFor(2_000);
  await expect(names(page)).toHaveCount(7);
  await expect(page.getByRole('status')).toHaveText('The connection is back. 7 rooms are free for 30 minutes.');
  await expect(page.getByRole('heading', { name: 'Book a room now' })).toBeFocused();
});

test('who returns finds the focus on the same room, or on the title', async ({ page, server }) => {
  const returnAt = async (time: string) => {
    await page.clock.setSystemTime(new Date(at(time)));
    await comeBack(page);
    await expect(page.getByText(`Free when checked at ${time}`)).toBeVisible();
  };
  await page.goto('/');
  await button(page, 'Book Birch').focus();
  await returnAt('14:12');
  await expect(button(page, 'Book Birch')).toBeFocused();
  server.take('r-204');
  await returnAt('14:14');
  await expect(page.getByRole('heading', { name: 'Book a room now' })).toBeFocused();
});

test('a booking that ends while its sign is open makes way for the open question', async ({ page, server, context }) => {
  server.onBooking = (route) => {
    server.take('r-204');
    return json(201, { id: 'b-1', roomId: 'r-204', start: at('14:10'), end: at('14:20') })(route);
  };
  await states['success-open-question']!(page, server, context);
  await page.clock.fastForward('10:00');
  await expect(result(page, 'We do not know if Maple is yours')).toBeFocused();
  await expect(page.getByRole('main').getByText('Your booking of Birch has ended.')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Your booking of Birch has ended.');
  await button(page, 'Check again').click();
  await expect(page.getByText('Your booking of Birch has ended.')).toHaveCount(0);
});

test('a question about a booking that would be over by now makes way for the free rooms', async ({ page, server }) => {
  const works = server.onRooms;
  const title = page.getByRole('heading', { name: 'Book a room now' });
  await states['error-maybe-yours']!(page, server, page.context());
  await page.clock.fastForward('29:00');
  await comeBack(page);
  await expect(result(page, 'We do not know if Birch is yours')).toBeVisible();
  await page.clock.fastForward('01:00');
  await comeBack(page);
  await expect(names(page)).toHaveCount(6);
  await expect(title).toBeFocused();
  // The same when the app looks by itself.
  server.onBooking = noConnection;
  server.onRooms = () => noConnection;
  await button(page, 'Book Maple').click();
  await expect(result(page, 'We do not know if Maple is yours')).toBeVisible();
  server.take('r-205');
  server.onRooms = works;
  await page.clock.fastForward('45:00');
  await expect(names(page)).toHaveCount(5);
  await expect(title).toBeFocused();
});

test('who loses a second room and the first one with it reads both, and that they have none', async ({ page, server }) => {
  await states['after-cancel-taken']!(page, server, page.context());
  const plate = result(page, 'Maple was already taken');
  await expect(plate).toBeFocused();
  await expect(plate).toHaveAccessibleDescription('Somebody else was faster. Nothing was booked.');
  await expect(page.getByRole('status')).toHaveText('Birch is no longer booked for you. 6 rooms are free for 30 minutes.');
});

test('the focus on Show goes to the title when the booking is gone', async ({ page, server }) => {
  const title = page.getByRole('heading', { name: 'Book a room now' });
  for (const minutes of ['00:02', '02:00']) {
    await haveBirch(page);
    await button(page, 'Show Birch').focus();
    await page.clock.fastForward(minutes);
    server.cancelBirch();
    await comeBack(page);
    await expect(button(page, 'Book Birch')).toBeVisible();
    await expect(title).toBeFocused();
    await forget(page);
  }
});

test('a booking that was cancelled is noticed below a plate, and makes way for an open question', async ({ page, server, context }) => {
  const works = server.onRooms;
  await states['error-unknown-yours']!(page, server, context);
  await button(page, 'Show Birch').click();
  server.onRooms = works;
  server.take('r-205');
  server.cancelBirch();
  await page.clock.runFor(2_000);
  await comeBack(page);
  await expect(result(page, 'We do not know if Maple is yours')).toBeFocused();
  await expect(page.getByRole('main').getByText('Birch is no longer booked for you.')).toBeVisible();
  await expect(page.getByText('You booked Birch')).toHaveCount(0);
});

test('a room that is free again just before the end of its booking has ended', async ({ page, server }) => {
  await haveBirch(page);
  await page.clock.fastForward('29:30');
  server.cancelBirch();
  await button(page, 'Check again').click();
  await expect(page.getByRole('main').getByText('Your booking of Birch has ended.')).toBeVisible();
});

test('without a connection a narrow phone keeps the space of "Check again"', async ({ page, server, context }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await states.offline!(page, server, context);
  await expect(button(page, 'Check again')).toHaveCount(0);
  const before = await button(page, 'Book Alder').boundingBox();
  await context.setOffline(false);
  await expect(result(page, 'The connection is back.')).toBeVisible();
  await expect(button(page, 'Check again')).toBeVisible();
  expect(await button(page, 'Book Alder').boundingBox()).toEqual(before);
});

test.describe('with a mouse', () => {
  test.use({ isMobile: false, hasTouch: false });

  test('browser zoom doubles the name and the time on the sign, and on a small window they stay as large as they are', async ({ page, server }) => {
  for (const state of ['success', 'success-long-name', 'success-no-end']) {
    await states[state]!(page, server, page.context());
    const sizes = () => page.locator('.sign-big').evaluateAll((all) => all.map((one) => parseFloat(getComputedStyle(one).fontSize)));
    for (const width of [768, 1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const before = await sizes();
      // Zoom to 200% halves the window, and each pixel is twice as large.
      await page.setViewportSize({ width: width / 2, height: 400 });
      (await sizes()).forEach((size, i) => expect(size * 2, `${state} at ${width}`).toBeGreaterThanOrEqual(before[i]! * (width >= 1280 ? 1.99 : 1)));
    }
    await page.setViewportSize({ width: 390, height: 664 });
    await forget(page);
    server.free[30] = Object.values(rooms);
  }
  });
});

test('on a narrow phone, "Check again" stands beside the time', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  const isBeside = async () => {
    const line = await page.getByText('Free when checked at 14:10').boundingBox();
    const link = await button(page, 'Check again').boundingBox();
    expect(Math.abs(line!.y + line!.height / 2 - (link!.y + link!.height / 2))).toBeLessThan(2);
  };
  await isBeside();
  await page.addStyleTag({ content: wideFont });
  await isBeside();
});

test('a plate that follows another is a new one with the focus, so that it is read out', async ({ page, server }) => {
  const isNew = () => page.evaluate(() => {
    const plate = document.activeElement as HTMLElement;
    if (plate.dataset.focus !== 'result' || plate.hasAttribute('data-seen')) return false;
    plate.setAttribute('data-seen', '');
    return true;
  });
  const works = server.onRooms;
  server.onBooking = never;
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  let answer = () => {};
  const held = new Promise<void>((done) => { answer = done; });
  server.onRooms = () => async (route) => {
    await held;
    await noConnection(route);
  };
  await button(page, 'Book Birch').click();
  await waitInVain(page, server);
  await expect(result(page, 'No answer yet')).toBeFocused();
  expect(await isNew()).toBe(true);
  answer();
  await expect(result(page, 'We do not know if Birch is yours')).toHaveAccessibleDescription(/could not look up/);
  expect(await isNew()).toBe(true);
  server.take('r-204');
  server.onRooms = works;
  await page.clock.runFor(10_500);
  await expect(result(page, 'We do not know if Birch is yours')).toHaveAccessibleDescription(/no longer free/);
  expect(await isNew()).toBe(true);
});

test('who returns to "Show rooms for 30 minutes" finds the focus on the title', async ({ page, server, context }) => {
  await states['empty-60']!(page, server, context);
  await button(page, 'Show rooms for 30 minutes').focus();
  server.onRooms = (minutes) => later(300, json(200, server.free[minutes]));
  await page.clock.fastForward('02:00');
  await comeBack(page);
  await expect(page.getByRole('heading', { name: 'Book a room now' })).toBeFocused();
});

test.describe('a plate above the list goes with a press, and not by itself', () => {
  const gone = 'Birch is no longer booked for you.';
  const title = (page: Page) => page.getByRole('heading', { name: 'Book a room now' });
  /** Birch is booked, and a plate says what became of Maple, or that the connection is back. */
  const plates: [name: string, plate: string, focus: (page: Page) => Locator, reach: (page: Page, server: Server, context: BrowserContext) => Promise<void>][] = [
    ['taken', 'Maple was already taken', (page) => result(page, 'Maple was already taken'), async (page, server) => {
      server.onBooking = (route) => {
        server.take('r-205');
        return status(409)(route);
      };
      await button(page, 'Book Maple').click();
    }],
    ['refused', 'Maple was not booked', (page) => button(page, 'Try Maple again'), async (page, server) => {
      server.onBooking = status(400);
      await button(page, 'Book Maple').click();
    }],
    ['not answered', 'Maple was not booked', (page) => button(page, 'Try Maple again'), async (page, server) => {
      server.onBooking = status(502);
      await button(page, 'Book Maple').click();
      await outlast(page, button(page, 'Try Maple again'));
    }],
    ['connected', 'The connection is back.', (page) => result(page, 'The connection is back.'), async (page, _server, context) => {
      await cut(page, context);
      await expect(result(page, 'No connection')).toBeVisible();
      await mend(page, context);
    }],
  ];
  for (const [name, plate, focus, reach] of plates) {
    for (const away of ['00:02', '05:00']) {
      test(`${name}: Birch is cancelled, and the person returns after ${away}`, async ({ page, server, context }) => {
        await haveBirch(page);
        await reach(page, server, context);
        await expect(result(page, plate)).toBeVisible();
        await focus(page).focus();
        await result(page, plate).evaluate((one) => one.setAttribute('data-seen', ''));
        server.cancelBirch();
        const works = server.onRooms;
        server.onRooms = (minutes) => later(300, works(minutes));
        await page.clock.fastForward(away);
        await comeBack(page);
        await expect(page.getByRole('main').getByText(gone)).toBeVisible();
        await expect(button(page, 'Book Birch')).toBeVisible();
        // Who was away for longer has no use for the news that the connection is back.
        const isOver = name === 'connected' && away === '05:00';
        if (isOver) await expect(result(page, plate)).toHaveCount(0);
        else await expect(result(page, plate)).toHaveAttribute('data-seen');
        await expect(isOver ? title(page) : focus(page)).toBeFocused();
        if (name === 'taken' || name === 'refused') await expect(result(page, plate)).toHaveAccessibleDescription(/Nothing was booked\.$/);
        await expect(page.getByRole('status')).toHaveText(`${gone} ${name === 'taken' ? 6 : 7} rooms are free for 30 minutes.`);
        await button(page, 'Check again').click();
        await expect(button(page, 'Book Birch')).toBeVisible();
        await expect(result(page, plate)).toHaveCount(0);
        await expect(page.getByText(gone)).toHaveCount(0);
      });
    }
  }

  test('its button works while the list is loaded again', async ({ page, server }) => {
    const works = server.onBooking;
    await states['error-not-booked']!(page, server, page.context());
    server.onBooking = works;
    server.onRooms = () => never;
    await page.clock.fastForward('02:00');
    await comeBack(page);
    await expect(names(page)).toHaveCount(0);
    await button(page, 'Try Birch again').click();
    await expect(result(page, 'Booked Birch Floor 2')).toBeFocused();
  });

  test('but it goes when the booking would have ended', async ({ page, server }) => {
    const returnLater = async (time: string) => {
      const asked = server.asked.length;
      await page.clock.fastForward(time);
      await comeBack(page);
      await expect.poll(() => server.asked.length).toBeGreaterThan(asked);
      await expect(names(page).first()).toBeVisible();
    };
    await states['error-not-booked']!(page, server, page.context());
    await button(page, 'Try Birch again').focus();
    await returnLater('02:00');
    await expect(button(page, 'Try Birch again')).toBeFocused();
    await expect(result(page, 'Birch was not booked')).toHaveAccessibleDescription(/still free at 14:12/);
    server.onBooking = (route) => {
      server.take('r-205');
      return status(409)(route);
    };
    await button(page, 'Book Maple').click();
    await expect(result(page, 'Maple was already taken')).toBeFocused();
    await returnLater('29:00');
    await expect(result(page, 'Maple was already taken')).toBeFocused();
    await returnLater('02:00');
    await expect(page.getByText('was already taken')).toHaveCount(0);
    await expect(title(page)).toBeFocused();
  });
});

test('the focus stays where the person has moved it while the list loads', async ({ page, server }) => {
  await page.goto('/');
  await button(page, 'Book Birch').focus();
  server.onRooms = () => later(500, json(200, server.free[30]));
  await page.clock.fastForward('02:00');
  await comeBack(page);
  await expect(names(page)).toHaveCount(0);
  await page.getByRole('radio', { name: '30 minutes' }).focus();
  await expect(names(page)).toHaveCount(7);
  await expect(page.getByRole('radio', { name: '30 minutes' })).toBeFocused();
});

test('a room that is gone when the connection is back does not take the focus with it', async ({ page, server, context }) => {
  await states.offline!(page, server, context);
  await button(page, 'Book Birch').focus();
  server.take('r-204');
  await context.setOffline(false);
  await expect(names(page)).toHaveCount(6);
  await expect(page.getByRole('heading', { name: 'Book a room now' })).toBeFocused();
});

test('a timer that fires too early does not keep a booking alive', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Book Birch').click();
  await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
  // The clock of the phone is set back by a minute, the timer runs on.
  await page.clock.pauseAt(new Date(at('14:12')));
  await page.clock.setSystemTime(new Date(at('14:11')));
  await page.clock.runFor(28 * 60_000 + 1_000);
  await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
  await page.clock.runFor(60_000);
  await expect(page.getByRole('heading', { name: 'Book a room now' })).toBeVisible();
});

test('a long name without a space stays on the screen', async ({ page, server }) => {
  const long = { ...rooms.birch, name: 'Besprechungsraumnordostfluegelerdgeschoss' };
  server.free[30] = [long, rooms.maple];
  await page.setViewportSize({ width: 320, height: 568 });
  const fits = async () => (await tooWide(page)) <= 0;
  await page.goto('/');
  await button(page, `Book ${long.name}`).click();
  await expect(page.getByText('Wrong room? Cancel it in Outlook.')).toBeVisible();
  expect(await fits()).toBe(true);
  // It breaks before it gets too small to read at the door.
  expect(await page.locator('.sign-big').first().evaluate((one) => parseFloat(getComputedStyle(one).fontSize))).toBeGreaterThanOrEqual(32);
  await button(page, 'Back to the free rooms').click();
  await expect(names(page)).toHaveText(['Maple']);
  expect(await fits()).toBe(true);
  await page.clock.fastForward('30:00');
  await expect(page.getByRole('main').getByText(`Your booking of ${long.name} has ended.`)).toBeVisible();
  expect(await fits()).toBe(true);
});

test('a connection that drops again is said again', async ({ page, server, context }) => {
  await states['after-offline']!(page, server, context);
  await result(page, 'The connection is back.').evaluate((plate) => plate.setAttribute('data-seen', ''));
  const row = () => button(page, 'Book Alder').boundingBox();
  const before = await row();
  await context.setOffline(true);
  const plate = result(page, 'No connection');
  await expect(plate).toBeFocused();
  await expect(plate).not.toHaveAttribute('data-seen');
  expect(await row()).toEqual(before);
});

test.describe('somebody was faster, and then the connection breaks', () => {
  const lose = async (page: Page, server: Server, context: BrowserContext) => {
    const works = server.onRooms;
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    server.onBooking = async (route) => {
      server.take('r-204');
      server.onRooms = () => async (request) => {
        await context.setOffline(true);
        await noConnection(request);
      };
      await status(409)(route);
    };
    await button(page, 'Book Birch').click();
    await expect(result(page, 'No connection')).toBeFocused();
    server.onRooms = works;
  };

  test('nothing can be booked, and the loss is told when the connection is back', async ({ page, server, context }) => {
    await lose(page, server, context);
    await expect(names(page)).toHaveCount(6);
    for (const name of await names(page).allTextContents()) await expect(button(page, `Book ${name}`)).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('radio', { name: '60 minutes' })).toBeDisabled();
    const before = await button(page, 'Book Alder').boundingBox();
    await context.setOffline(false);
    const taken = result(page, 'Birch was already taken');
    await expect(taken).toBeFocused();
    await expect(taken).toHaveAccessibleDescription('Somebody else was faster. Nothing was booked.');
    await expect(button(page, 'Book Maple')).not.toHaveAttribute('aria-disabled');
    expect(await button(page, 'Book Alder').boundingBox()).toEqual(before);
    // Told once. The next time it is only the connection.
    await context.setOffline(true);
    await expect(result(page, 'No connection')).toBeFocused();
    await context.setOffline(false);
    await expect(result(page, 'The connection is back.')).toBeVisible();
  });

  test('also when no other room was in the list', async ({ page, server, context }) => {
    server.free = { 30: [rooms.birch], 60: [] };
    const works = server.onRooms;
    await page.goto('/');
    await expect(names(page)).toHaveCount(1);
    server.onBooking = async (route) => {
      server.take('r-204');
      server.onRooms = () => async (request) => {
        await context.setOffline(true);
        await noConnection(request);
      };
      await status(409)(route);
    };
    await button(page, 'Book Birch').click();
    await expect(result(page, 'No connection')).toBeFocused();
    server.onRooms = works;
    await context.setOffline(false);
    await expect(result(page, 'Birch was already taken')).toHaveAccessibleDescription(/No other room is free for 30 minutes/);
  });
});

/** The connection goes, and the page knows. */
const cut = async (page: Page, context: BrowserContext) => {
  await context.setOffline(true);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
};
const mend = async (page: Page, context: BrowserContext) => {
  await context.setOffline(false);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
};

test('an answer that has waited for hours is no news any more', async ({ page, server, context }) => {
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  const works = server.onRooms;
  server.onBooking = async (route) => {
    await cut(page, context);
    await status(409)(route);
  };
  await button(page, 'Book Birch').click();
  await expect(result(page, 'No connection')).toBeFocused();
  // Meanwhile Birch is free again. The app has tried in vain, and the page has stayed open.
  server.onRooms = works;
  await page.clock.fastForward('03:00:00');
  await mend(page, context);
  await expect(result(page, 'The connection is back.')).toBeVisible();
  await expect(names(page)).toHaveCount(7);
  await expect(page.getByText('was already taken')).toHaveCount(0);
});

test('somebody was faster, and with 60 minutes the person waits no longer than five seconds', async ({ page, server }) => {
  server.free[60] = [rooms.maple];
  const works = server.onRooms;
  await holdTime(page);
  await page.goto('/');
  await page.getByText('60 minutes').click();
  await expect(names(page)).toHaveText(['Maple']);
  server.free[60] = [];
  server.onBooking = status(409);
  // Each answer comes just in time for a limit of its own.
  const held: (() => void)[] = [];
  server.onRooms = (minutes) => async (route) => {
    await new Promise<void>((done) => { held.push(done); });
    await works(minutes)(route).catch(() => {});
  };
  server.isHolding = true;
  await button(page, 'Book Maple').click();
  await expect.poll(() => held.length).toBe(1);
  await page.clock.runFor(4_500);
  held[0]!();
  await expect.poll(() => held.length).toBe(2);
  await page.clock.runFor(600);
  await expect(result(page, 'Maple was already taken')).toBeFocused();
  await expect(page.getByRole('heading', { name: 'No other room is free for 60 minutes' })).toBeVisible();
  held[1]!();
});

test('a list that arrives after the connection has gone cannot be used', async ({ page, server, context }) => {
  const works = server.onRooms;
  server.onRooms = (minutes) => async (route) => {
    await cut(page, context);
    await works(minutes)(route);
  };
  await page.goto('/');
  await expect(result(page, 'No connection')).toBeFocused();
  await expect(button(page, 'Book Birch')).toHaveAttribute('aria-disabled', 'true');
  server.onRooms = works;
  await mend(page, context);
  await expect(button(page, 'Book Birch')).not.toHaveAttribute('aria-disabled');
});

test('a connection that goes again while the app reconnects leaves everything off', async ({ page, server, context }) => {
  const works = server.onRooms;
  await states.offline!(page, server, context);
  server.onRooms = (minutes) => async (route) => {
    await cut(page, context);
    await works(minutes)(route);
  };
  await context.setOffline(false);
  await expect.poll(() => server.asked.length).toBe(2);
  await settled(page, server);
  await expect(result(page, 'No connection')).toBeVisible();
  await expect(button(page, 'Book Birch')).toHaveAttribute('aria-disabled', 'true');
  server.onRooms = works;
  await mend(page, context);
  await expect(result(page, 'The connection is back.')).toBeVisible();
});

test.describe('the connection goes and comes back while a request is on its way', () => {
  const blinks = (page: Page, context: BrowserContext, answer: (route: Route) => Promise<void>) => async (route: Route) => {
    await cut(page, context);
    await mend(page, context);
    await answer(route);
  };
  const isUsable = async (page: Page) => {
    await expect(result(page, 'No connection')).toHaveCount(0);
    await expect(button(page, 'Book Maple')).not.toHaveAttribute('aria-disabled');
    await expect(button(page, 'Check again')).not.toHaveAttribute('aria-disabled');
  };

  test('the list', async ({ page, server, context }) => {
    const works = server.onRooms;
    server.onRooms = (minutes) => blinks(page, context, works(minutes));
    await page.goto('/');
    await isUsable(page);
    await button(page, 'Check again').click();
    await expect.poll(() => server.asked.length).toBe(2);
    await isUsable(page);
  });

  for (const [code, text] of [[409, 'Birch was already taken'], [400, 'Birch was not booked'], [503, 'Birch was not booked']] as const) {
    test(`a booking with the answer ${code}`, async ({ page, server, context }) => {
      await page.goto('/');
      await expect(names(page)).toHaveCount(7);
      server.onBooking = blinks(page, context, status(code));
      await button(page, 'Book Birch').click();
      if (code === 503) await outlast(page, result(page, text));
      await expect(result(page, text)).toBeFocused();
      await isUsable(page);
    });
  }

  test('the look-up after a booking without an answer', async ({ page, server, context }) => {
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    const works = server.onRooms;
    server.onRooms = (minutes) => blinks(page, context, works(minutes));
    server.onBooking = status(503);
    await button(page, 'Book Birch').click();
    await outlast(page, result(page, 'Birch was not booked'));
    await expect(result(page, 'Birch was not booked')).toBeFocused();
    await isUsable(page);
  });
});

test('No connection never stays when the server can be reached, whatever the browser says', async ({ page }) => {
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { get: () => false });
    window.dispatchEvent(new Event('offline'));
  });
  await expect(result(page, 'No connection')).toBeVisible();
  await page.clock.runFor(10_500);
  await expect(result(page, 'The connection is back.')).toBeVisible();
});

test.describe('what became of a booking is told, also when the connection has gone before', () => {
  /** Birch is booked before, or not. The server answers the booking of Maple, and then the connection goes. */
  const lose = async (page: Page, server: Server, context: BrowserContext, code: number) => {
    await haveBirch(page);
    server.onBooking = async (route) => {
      await cut(page, context);
      if (code === 409) server.take('r-205');
      await status(code)(route);
    };
    await button(page, 'Book Maple').click();
    await expect(result(page, 'No connection')).toBeFocused();
  };
  const outcomes = [[409, 'Maple was already taken', 'Somebody else was faster.'], [400, 'Maple was not booked', 'The server refused the booking.']] as const;
  for (const [code, title, text] of outcomes) {
    test(`${code}, by itself`, async ({ page, server, context }) => {
      await lose(page, server, context, code);
      await mend(page, context);
      await expect(result(page, title)).toBeFocused();
      await expect(result(page, title)).toHaveAccessibleDescription(text);
      await expect(page.getByRole('status')).toHaveText(`The connection is back. ${code === 409 ? 5 : 6} rooms are free for 30 minutes.`);
    });

    test(`${code}, after Show and back`, async ({ page, server, context }) => {
      await lose(page, server, context, code);
      await button(page, 'Show Birch').click();
      await mend(page, context);
      await button(page, 'Back to the free rooms').click();
      await expect(result(page, title)).toBeFocused();
      await button(page, 'Check again').click();
      await expect(button(page, 'Book Alder')).toBeVisible();
      await expect(result(page, title)).toHaveCount(0);
    });

    test(`${code}, after a reload`, async ({ page, server, context }) => {
      // Playwright cannot load a page without a connection, so the return of it is hidden from the app.
      await page.addInitScript(() => window.addEventListener('online', (event) => event.stopImmediatePropagation(), { capture: true }));
      await lose(page, server, context, code);
      await context.setOffline(false);
      await page.reload();
      await expect(result(page, title)).toBeFocused();
      await page.reload();
      await expect(names(page).first()).toBeVisible();
      await expect(result(page, title)).toHaveCount(0);
    });

    test(`${code}, after the list could not be loaded`, async ({ page, server, context }) => {
      await lose(page, server, context, code);
      const works = server.onRooms;
      server.onRooms = () => status(500);
      await mend(page, context);
      for (let i = 0; i < 6; i += 1) await page.clock.runFor(1_600);
      await expect(result(page, 'The free rooms could not be loaded')).toBeVisible();
      server.onRooms = works;
      await button(page, 'Try again').click();
      await expect(result(page, title)).toBeFocused();
    });
  }

  test('a room that seemed free is looked up again', async ({ page, server, context }) => {
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    const works = server.onRooms;
    server.onBooking = status(503);
    server.onRooms = (minutes) => async (route) => {
      await cut(page, context);
      await works(minutes)(route);
    };
    await button(page, 'Book Birch').click();
    await expect(result(page, 'We do not know if Birch is yours')).toHaveAccessibleDescription(/We could not look up/);
    server.onRooms = works;
    await mend(page, context);
    // It is still free, and the server may still be at work.
    await expect(result(page, 'No answer yet')).toBeFocused();
    await outlast(page, result(page, 'Birch was not booked'));
    await expect(result(page, 'Birch was not booked')).toBeFocused();
  });
});

test('a phone that slept through the return of the connection looks for itself', async ({ page, server, context }) => {
  // The event is not delivered while the app is in the background.
  await page.addInitScript(() => window.addEventListener('online', (event) => event.stopImmediatePropagation(), { capture: true }));
  await states.offline!(page, server, context);
  await context.setOffline(false);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
  await settled(page, server);
  await expect(result(page, 'No connection')).toBeVisible();
  await comeBack(page);
  await expect(result(page, 'The connection is back.')).toBeVisible();
});

test('long after a try without an answer, a room that is taken is not perhaps yours', async ({ page, server }) => {
  await states['error-not-booked']!(page, server, page.context());
  await page.clock.fastForward('03:00:00');
  server.onBooking = status(409);
  await button(page, 'Try Birch again').click();
  await expect(result(page, 'Birch was already taken')).toHaveAccessibleDescription('Somebody else was faster. Nothing was booked.');
});

test('the answer to a second try stays the same after a look at the first room, and after a reload', async ({ page, server }) => {
  await haveBirch(page);
  server.onBooking = status(503);
  await button(page, 'Book Maple').click();
  await outlast(page, button(page, 'Try Maple again'));
  server.onBooking = status(409);
  await button(page, 'Try Maple again').click();
  const again = result(page, 'Maple was already taken, perhaps by you');
  await expect(again).toBeFocused();
  await button(page, 'Show Birch').click();
  await button(page, 'Back to Maple').click();
  await expect(again).toBeFocused();
  await page.reload();
  await expect(again).toBeFocused();
  await expect(again).toHaveAccessibleDescription(/Your earlier try may have worked/);
  await button(page, 'Back to the free rooms').click();
  await expect(names(page)).toHaveCount(6);
});

test('who may have a room does not read that they have none', async ({ page, server }) => {
  await states['error-maybe-yours']!(page, server, page.context());
  await button(page, 'Back to the free rooms').click();
  server.onBooking = status(409);
  await button(page, 'Book Maple').click();
  await expect(result(page, 'Maple was already taken')).toHaveAccessibleDescription('Somebody else was faster.');
});

test('the connection comes back while the focus is on Show, and it stays there', async ({ page, server, context }) => {
  await page.goto('/');
  await button(page, 'Book Birch').click();
  await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
  const works = server.onRooms;
  server.onRooms = () => async (route) => {
    await context.setOffline(true);
    await noConnection(route);
  };
  await button(page, 'Back to the free rooms').click();
  await expect(result(page, 'No connection')).toBeFocused();
  server.onRooms = works;
  await button(page, 'Show Birch').focus();
  await context.setOffline(false);
  await expect(names(page)).toHaveCount(6);
  await expect(button(page, 'Show Birch')).toBeFocused();
});

test('a phone whose clock is far ahead still shows the sign', async ({ page }) => {
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  await page.clock.setSystemTime(new Date(at('15:00')));
  await button(page, 'Book Birch').click();
  const sign = result(page, 'Booked Birch Floor 2');
  await expect(sign).toHaveAccessibleDescription('Yours until 14:40');
  await page.reload();
  await expect(sign).toBeVisible();
  await page.clock.fastForward('30:01');
  await expect(page.getByRole('main').getByText('Your booking of Birch has ended.')).toBeVisible();
});

test('a long word in a name breaks on every plate', async ({ page, server }) => {
  const name = 'Besprechungsraumnordostfluegelerdgeschoss';
  const sizes = async (where: string) => {
    for (const [width, text] of [[390, 100], [320, 100], [390, 200], [320, 200]] as const) {
      await page.setViewportSize({ width, height: 664 });
      await page.evaluate((percent) => { document.documentElement.style.fontSize = `${percent}%`; }, text);
      expect(await tooWide(page), `${where} at ${width}, text ${text}%`).toBeLessThanOrEqual(0);
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  };
  server.free = { 30: [rooms.birch, { ...rooms.maple, name }], 60: [] };
  const works = server.onRooms;
  await haveBirch(page, name);
  server.onBooking = status(503);
  await button(page, `Book ${name}`).click();
  await outlast(page, result(page, `${name} was not booked`));
  await sizes('not booked');
  let answer = () => {};
  const held = new Promise<void>((done) => { answer = done; });
  server.onRooms = () => async (route) => {
    await held;
    await noConnection(route);
  };
  await button(page, `Try ${name} again`).click();
  await expect(result(page, 'No answer yet')).toBeVisible();
  await sizes('checking');
  answer();
  await expect(result(page, `We do not know if ${name} is yours`)).toBeVisible();
  await sizes('unknown');
  await button(page, 'Show Birch').click();
  await expect(button(page, `Back to ${name}`)).toBeVisible();
  await sizes('back to');
  server.onRooms = works;
  server.take('r-205');
  await button(page, `Back to ${name}`).click();
  await expect(result(page, `We do not know if ${name} is yours`)).toHaveAccessibleDescription(/was no longer free for/);
  await sizes('perhaps yours');
});

test('a phone whose clock is some minutes off ends the booking at the right moment', async ({ page, server }) => {
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  await page.clock.setSystemTime(new Date(at('14:30')));
  server.onBooking = (route) => route.fulfill({
    status: 201, headers: { Date: 'Mon, 11 Jan 2027 13:10:00 GMT' }, json: { id: 'b-1', roomId: 'r-204', start: at('14:10'), end: at('14:40') },
  });
  await button(page, 'Book Birch').click();
  const sign = result(page, 'Booked Birch Floor 2');
  await expect(sign).toBeVisible();
  await page.clock.fastForward('29:00');
  await expect(sign).toHaveAccessibleDescription('Yours until 14:40');
  await page.clock.fastForward('01:10');
  await expect(sign).toHaveCount(0);
});

test('who has read that a booking did not work also reads that they have no room', async ({ page, server }) => {
  await states['error-not-booked']!(page, server, page.context());
  server.onBooking = status(400);
  await button(page, 'Book Maple').click();
  await expect(result(page, 'Maple was not booked')).toHaveAccessibleDescription('The server refused the booking. Nothing was booked.');
});
