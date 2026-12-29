import type { Locator, Page } from '@playwright/test';
import { at, button, comeBack, expect, haveBirch, heading, json, later, names, never, noConnection, outlast, result, rooms, status, test, waitInVain, type Server } from './support.ts';

const allNames = ['Alder', 'Hazel', 'Horse Chestnut', 'Birch', 'Maple', 'Elm', 'Weeping Willow'];

test.describe('the free rooms', () => {
  test('are listed by floor', { tag: '@AC-free-6mfi' }, async ({ page, server }) => {
    await page.goto('/');
    await expect(names(page)).toHaveText(allNames);
    await expect(page.getByRole('radio', { name: '30 minutes' })).toBeChecked();
    await expect(page.getByText('Free now, checked at 14:10')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/Floor\s*1/, /Floor\s*2/, /Floor\s*3/]);
    const floor = (number: number) => page.getByRole('region', { name: `Floor ${number}` }).getByRole('heading', { level: 3 });
    await expect(floor(1)).toHaveText(['Alder', 'Hazel', 'Horse Chestnut']);
    await expect(floor(2)).toHaveText(['Birch', 'Maple']);
    await expect(floor(3)).toHaveText(['Elm', 'Weeping Willow']);
    await expect(page.getByRole('listitem').filter({ hasText: 'Birch' })).toContainText('free until 15:00, 6 seats');
    expect(server.asked).toEqual(['30']);
  });

  test('for 60 minutes are only those that are free for that long', { tag: '@AC-minutes-glkt' }, async ({ page, server }) => {
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    await page.getByText('60 minutes').click();
    await expect(names(page)).toHaveText(['Alder', 'Horse Chestnut', 'Maple', 'Weeping Willow']);
    await expect(page.getByRole('radio', { name: '60 minutes' })).toBeChecked();
    expect(server.asked).toEqual(['30', '60']);
  });

  test('belong to the last choice of minutes', { tag: '@AC-last-lvqn' }, async ({ page, server }) => {
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    let answered = false;
    server.onRooms = (minutes) => async (route) => {
      if (minutes === 60) await new Promise((done) => setTimeout(done, 1000));
      await json(200, server.free[minutes])(route).catch(() => {});
      if (minutes === 60) answered = true;
    };
    await page.getByText('60 minutes').click();
    await expect.poll(() => server.asked).toEqual(['30', '60']);
    await page.getByText('30 minutes').click();
    await expect(names(page)).toHaveCount(7);
    await expect.poll(() => answered).toBe(true);
    await page.waitForTimeout(200);
    await expect(names(page)).toHaveText(allNames);
    await expect(page.getByRole('radio', { name: '30 minutes' })).toBeChecked();
  });

  test('are loaded again when somebody returns after more than a minute', { tag: '@AC-return-r77b' }, async ({ page, server }) => {
    await page.goto('/');
    await expect(page.getByText('Free now, checked at 14:10')).toBeVisible();
    const visibility = (value: string) => page.evaluate((state) => {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
    await visibility('hidden');
    await page.clock.setSystemTime(new Date(at('14:12')));
    server.take('r-102');
    await visibility('visible');
    await expect(page.getByText('Free now, checked at 14:12')).toBeVisible();
    await expect(names(page)).toHaveCount(6);
    // A short look at another app changes nothing.
    await visibility('hidden');
    await visibility('visible');
    await page.waitForTimeout(200);
    expect(server.asked).toHaveLength(2);
  });

  test('that lack a detail are shown without it and can be booked', { tag: '@AC-partial-2gol' }, async ({ page, server }) => {
    const { seats: _seats, ...alder } = rooms.alder;
    const { freeUntil: _until, ...hazel } = rooms.hazel;
    const { floor: _floor, ...willow } = rooms.willow;
    server.free[30] = [willow, rooms.birch, hazel, alder, { floor: 3, seats: 4 }];
    server.onBooking = (route) => {
      server.take('r-302');
      return json(201, { id: 'b-1', roomId: 'r-302' })(route);
    };
    await page.goto('/');
    await expect(names(page)).toHaveText(['Alder', 'Hazel', 'Birch', 'Weeping Willow']);
    const facts = (name: string) => page.getByRole('listitem').filter({ hasText: name }).getByRole('paragraph');
    await expect(facts('Alder')).toHaveText('free until 15:30');
    await expect(facts('Hazel')).toHaveText('free for 30 minutes, 2 seats');
    await expect(facts('Weeping Willow')).toHaveText('free until 17:00, 8 seats, floor not known');
    await button(page, 'Book Weeping Willow').click();
    await expect(result(page, 'Booked Weeping Willow')).toHaveAccessibleDescription('Yours for 30 min from 14:10');
    await button(page, 'Back to the free rooms').click();
    await expect(page.getByText('Weeping Willow is yours for 30 minutes from 14:10')).toBeVisible();
  });

  test('none, for 30 or for 60 minutes', { tag: '@AC-none-apq7' }, async ({ page, server }) => {
    server.free = { 30: [], 60: [] };
    await page.goto('/');
    await expect(heading(page, 'No room is free for 30 minutes')).toBeVisible();
    await expect(page.getByText('Check again in a few minutes.')).toBeVisible();
    await expect(page.getByText('Checked at 14:10')).toBeVisible();
    await page.getByText('60 minutes').click();
    await expect(heading(page, 'No room is free for 60 minutes')).toBeVisible();
    await expect(page.getByRole('main').getByText('None is free for 30 either.')).toBeVisible();
    server.free = { 30: [rooms.birch], 60: [] };
    await button(page, 'Check again').click();
    await expect(page.getByRole('main').getByText('1 room is free for 30.')).toBeVisible();
    await expect(button(page, 'Show rooms for 30 minutes')).toBeVisible();
  });

  test('cannot be loaded', { tag: '@AC-failed-rfq6' }, async ({ page, server }) => {
    const works = server.onRooms;
    server.onRooms = () => status(500);
    await page.goto('/');
    await expect(result(page, 'The free rooms could not be loaded')).toHaveAccessibleDescription('The server did not answer.');
    server.onRooms = works;
    await button(page, 'Try again').click();
    await expect(names(page)).toHaveText(allNames);
  });
});

const isAbove = async (one: Locator, other: Locator) => {
  const [upper, lower] = [await one.boundingBox(), await other.boundingBox()];
  return upper!.y + upper!.height <= lower!.y;
};

test.describe('a booking', () => {
  test('is one press, and ends when the server says', { tag: '@AC-book-jipr' }, async ({ page, server }) => {
    server.onBooking = json(201, { id: 'b-1', roomId: 'r-204', start: at('14:12'), end: at('14:42') });
    await page.goto('/');
    await button(page, 'Book Birch').click();
    const sign = result(page, 'Booked Birch Floor 2');
    await expect(sign).toBeFocused();
    await expect(sign).toHaveAccessibleDescription('Yours until 14:42');
    await expect(sign.getByText('14:42')).toBeVisible();
    await expect(page.getByText('Wrong room? Cancel it in Outlook.')).toBeVisible();
    expect(server.bookings).toEqual([{ roomId: 'r-204', minutes: 30 }]);
  });

  test('is never two', { tag: '@AC-once-fx3c' }, async ({ page, server }) => {
    server.onBooking = later(2000, server.onBooking);
    await page.goto('/');
    await button(page, 'Book Birch').dblclick();
    const busy = button(page, 'Booking Birch');
    await expect(busy).toBeFocused();
    for (const name of allNames.filter((one) => one !== 'Birch')) await expect(button(page, `Book ${name}`)).toHaveAttribute('aria-disabled', 'true');
    await button(page, 'Book Maple').click({ force: true });
    for (const name of ['30 minutes', '60 minutes']) await expect(page.getByRole('radio', { name })).toBeDisabled();
    await expect(page.getByText(/Booked/)).toHaveCount(0);
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
    expect(server.bookings).toEqual([{ roomId: 'r-204', minutes: 30 }]);
  });

  test('is still confirmed after a reload', { tag: '@AC-reload-y5lj' }, async ({ page, server }) => {
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
    await page.reload();
    await expect(result(page, 'Booked Birch Floor 2')).toBeFocused();
    await expect(result(page, 'Booked Birch Floor 2')).toHaveAccessibleDescription('Yours until 14:40');
    expect(server.bookings).toHaveLength(1);
  });

  test('stays in sight above the list', { tag: '@AC-yours-rci6' }, async ({ page }) => {
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await button(page, 'Back to the free rooms').click();
    await expect(names(page)).toHaveText(allNames.filter((name) => name !== 'Birch'));
    const line = page.getByRole('region', { name: 'Your room, Birch' });
    await expect(line).toContainText('Birch is yours until 14:40');
    expect(await isAbove(line, heading(page, 'Alder'))).toBe(true);
    await page.reload();
    await button(page, 'Show Birch').click();
    await expect(result(page, 'Booked Birch Floor 2')).toBeFocused();
  });

  test('ends, and the free rooms come back', { tag: '@AC-end-frpl' }, async ({ page }) => {
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
    await page.clock.fastForward('30:00');
    const ended = page.getByRole('paragraph').filter({ hasText: /^Your booking of Birch has ended\.$/ });
    await expect(ended).toBeVisible();
    await expect(heading(page, 'Book a room now')).toBeFocused();
    await expect(names(page)).toHaveCount(6);
    expect(await isAbove(ended, heading(page, 'Alder'))).toBe(true);
    await expect(page.getByRole('status')).toHaveText('Your booking of Birch has ended. 6 rooms are free for 30 minutes.');
    await expect(page.getByText('Yours until')).toHaveCount(0);
    await button(page, 'Check again').click();
    await expect(ended).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('6 rooms are free for 30 minutes.');
  });

  const gone = 'Birch is no longer booked for you. It is free again.';
  const ways: [string, string, (page: Page) => Promise<unknown>][] = [
    ['Check again', '30', (page) => button(page, 'Check again').click()],
    ['60 minutes', '60', (page) => page.getByText('60 minutes').click()],
    ['a return to the app', '30', comeBack],
    ['a click into the window beside Outlook', '30', (page) => page.evaluate(() => window.dispatchEvent(new Event('focus')))],
  ];
  for (const [way, minutes, look] of ways) {
    test(`that was cancelled in Outlook is gone after ${way}`, { tag: '@AC-gone-r2dm' }, async ({ page, server }) => {
      await haveBirch(page);
      await page.clock.runFor(2_000);
      const before = await button(page, 'Book Alder').boundingBox();
      server.cancelBirch();
      await look(page);
      const sentence = page.getByRole('paragraph').filter({ hasText: gone });
      await expect(sentence).toBeVisible();
      await expect(page.getByText('Birch is yours')).toHaveCount(0);
      await expect(button(page, 'Show Birch')).toHaveCount(0);
      await expect(page.getByRole('status')).toHaveText(`${gone} ${minutes === '60' ? '4 rooms are free for 60' : '7 rooms are free for 30'} minutes.`);
      expect(await isAbove(sentence, heading(page, 'Alder'))).toBe(true);
      expect(await button(page, 'Book Alder').boundingBox()).toEqual(before);
      if (minutes === '60') {
        await expect(heading(page, 'Birch')).toHaveCount(0);
        await page.getByText('30 minutes').click();
        await expect(sentence).toHaveCount(0);
      }
      await button(page, 'Book Birch').click();
      await expect(result(page, 'Booked Birch Floor 2')).toBeFocused();
      await button(page, 'Back to the free rooms').click();
      await expect(page.getByText('Birch is yours until 14:40')).toBeVisible();
      await expect(sentence).toHaveCount(0);
    });
  }

  for (const [way, look] of [['a return', comeBack], ['a reload', (page) => page.reload()]] as [string, (page: Page) => Promise<unknown>][]) {
    test(`that was cancelled closes its sign after ${way}, but not without an answer`, { tag: '@AC-stay-a4uy' }, async ({ page, server }) => {
      await page.goto('/');
      await button(page, 'Book Birch').click();
      const sign = result(page, 'Booked Birch Floor 2');
      await expect(sign).toBeFocused();
      const works = server.onRooms;
      const lookAgain = async () => {
        await page.clock.runFor(2_000);
        const asked = server.asked.length;
        await look(page);
        await expect.poll(() => server.asked.length).toBeGreaterThan(asked);
      };
      for (const answer of [() => status(500), () => noConnection, works]) {
        server.onRooms = answer;
        await lookAgain();
        await page.waitForTimeout(200);
        await expect(sign).toBeVisible();
        await expect(page.getByRole('status')).toHaveText('');
      }
      server.cancelBirch();
      await lookAgain();
      await expect(page.getByRole('paragraph').filter({ hasText: gone })).toBeVisible();
      await expect(sign).toHaveCount(0);
      await expect(names(page)).toHaveText(allNames);
      await expect(heading(page, 'Book a room now')).toBeFocused();
    });
  }

  test('is not gone because of a list from before', { tag: '@AC-proof-3lnm' }, async ({ page, server }) => {
    server.onBooking = json(201, { id: 'b-0', roomId: 'r-205', start: at('14:10'), end: at('14:40') });
    server.take('r-205');
    server.free[30].push(rooms.maple);
    await page.goto('/');
    await button(page, 'Book Maple').click();
    server.take('r-205');
    await button(page, 'Back to the free rooms').click();
    await expect(names(page)).toHaveCount(6);
    // The app asks if Maple is still theirs. The answer is on its way while Birch is booked, and has Birch as free.
    const works = server.onRooms;
    const old = [...server.free[30]];
    let arrive = () => {};
    let hasArrived = false;
    server.onRooms = () => async (route) => {
      await new Promise<void>((done) => { arrive = done; });
      await json(200, old)(route);
      hasArrived = true;
    };
    const asked = server.asked.length;
    await page.clock.runFor(2_000);
    await comeBack(page);
    await expect.poll(() => server.asked.length).toBe(asked + 1);
    server.onRooms = works;
    server.onBooking = (route) => {
      server.take('r-204');
      return json(201, { id: 'b-1', roomId: 'r-204', start: at('14:10'), end: at('14:40') })(route);
    };
    await button(page, 'Book Birch').click();
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
    arrive();
    await expect.poll(() => hasArrived).toBe(true);
    await page.waitForTimeout(200);
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
    await button(page, 'Back to the free rooms').click();
    await expect(page.getByText('Birch is yours until 14:40')).toBeVisible();
    await expect(heading(page, 'Birch')).toHaveCount(0);
    await expect(page.getByText(gone)).toHaveCount(0);
  });

  test('is refused', { tag: '@AC-refused-7rg2' }, async ({ page, server }) => {
    server.onBooking = status(400);
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await expect(result(page, 'Birch was not booked')).toHaveAccessibleDescription('The server refused the booking. You have no room yet.');
    await expect(names(page)).toHaveText(allNames);
    await expect(page.getByText(/Booked/)).toHaveCount(0);
  });

  test('comes from a device that the server does not know', { tag: '@AC-device-e4gb' }, async ({ page, server }) => {
    server.onBooking = status(403);
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await expect(result(page, 'The server does not know this device')).toHaveAccessibleDescription('Nothing was booked. Connect to the company Wi-Fi, then try again.');
    await button(page, 'Try again').click();
    await expect(names(page)).toHaveText(allNames);
  });
});

test.describe('somebody else was faster', () => {
  test('and other rooms are free', { tag: '@AC-taken-kioh' }, async ({ page, server }) => {
    server.onBooking = (route) => {
      server.take('r-204');
      return status(409)(route);
    };
    await page.goto('/');
    await button(page, 'Book Birch').click();
    const plate = result(page, 'Birch was just taken');
    await expect(plate).toBeFocused();
    await expect(plate).toHaveAccessibleDescription('Somebody else was faster. You have no room yet.');
    await expect(names(page)).toHaveText(allNames.filter((name) => name !== 'Birch'));
    expect(server.asked).toEqual(['30', '30']);
    await expect(page.getByText(/Booked/)).toHaveCount(0);
  });

  test('and nothing else is free for as long', { tag: '@AC-left-gn3t' }, async ({ page, server }) => {
    server.onBooking = (route) => {
      server.free = { 30: [rooms.elm, rooms.hazel], 60: [] };
      return status(409)(route);
    };
    await page.goto('/');
    await page.getByText('60 minutes').click();
    await button(page, 'Book Maple').click();
    await expect(result(page, 'Maple was just taken')).toHaveAccessibleDescription(
      'Somebody else was faster. You have no room yet. No other room is free for 60 minutes 2 rooms are free for 30.');
    await expect(heading(page, 'No other room is free for 60 minutes')).toBeVisible();
    await expect(page.getByText('2 rooms are free for 30.')).toBeVisible();
    await button(page, 'Show rooms for 30 minutes').click();
    await expect(names(page)).toHaveText(['Hazel', 'Elm']);
    await expect(page.getByRole('radio', { name: '30 minutes' })).toBeChecked();
  });
});

test.describe('no answer to a booking', () => {
  test('and the room is still free', { tag: '@AC-unanswered-l442' }, async ({ page, server }) => {
    const works = server.onBooking;
    server.onBooking = never;
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await waitInVain(page, server);
    const plate = result(page, 'Birch was not booked');
    await expect(plate).toBeFocused();
    await expect(plate).toHaveAccessibleDescription('The server did not answer, and the room is still free.');
    expect(server.bookings).toHaveLength(1);
    server.onBooking = works;
    await button(page, 'Try Birch again').click();
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
    expect(server.bookings).toHaveLength(2);
  });

  for (const [what, fail] of [['reset', (route) => route.abort('connectionreset')], ['502', status(502)], ['504', status(504)]] as [string, Server['onBooking']][]) {
    test(`but a quick failure (${what}), while the server is still at work`, { tag: '@AC-early-pdkz' }, async ({ page, server }) => {
      server.onBooking = fail;
      await page.goto('/');
      await button(page, 'Book Birch').click();
      const checking = result(page, 'No answer yet');
      await expect(checking).toBeFocused();
      await expect(checking).toHaveAccessibleDescription('The server did not answer. We are looking up if Birch is still free.');
      await page.clock.runFor(2_500);
      await expect.poll(() => server.asked.length).toBeGreaterThan(2);
      await expect(checking).toBeVisible();
      // Now the booking has gone through.
      server.take('r-204');
      const unsure = result(page, 'We do not know if Birch is yours');
      await outlast(page, unsure);
      await expect(unsure).toHaveAccessibleDescription(/Birch is taken now, perhaps by you/);
      await expect(page.getByText('was not booked')).toHaveCount(0);
      expect(server.bookings).toHaveLength(1);
    });
  }

  test('and a quick failure is not called one before ten seconds are over', { tag: '@AC-early-pdkz' }, async ({ page, server }) => {
    server.onBooking = status(502);
    await page.goto('/');
    await button(page, 'Book Birch').click();
    for (let second = 0; second < 8; second += 1) await page.clock.runFor(1_000);
    await expect(result(page, 'No answer yet')).toBeVisible();
    await page.clock.runFor(4_000);
    await expect(result(page, 'Birch was not booked')).toBeFocused();
    expect(server.bookings).toHaveLength(1);
  });

  test('and the room is taken', { tag: '@AC-maybe-as5r' }, async ({ page, server }) => {
    server.onBooking = async () => server.take('r-204');
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await waitInVain(page, server);
    await expect(result(page, 'We do not know if Birch is yours')).toHaveAccessibleDescription(
      'The server did not answer, and Birch is taken now, perhaps by you. Look in Outlook before you go in or book another room.');
    await expect(page.getByText(/Booked/)).toHaveCount(0);
    await button(page, 'Back to the free rooms').click();
    await expect(names(page)).toHaveCount(6);
  });

  test('and the second try ends with taken', { tag: '@AC-second-sq5j' }, async ({ page, server }) => {
    server.onBooking = never;
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await waitInVain(page, server);
    server.onBooking = status(409);
    await button(page, 'Try Birch again').click();
    await expect(result(page, 'Birch is taken, perhaps by you')).toHaveAccessibleDescription(
      'Your first try may have worked. Look in Outlook before you go in or book another room.');
    await expect(page.getByText('Somebody else was faster')).toHaveCount(0);
  });

  test('and no connection', { tag: '@AC-unknown-zdbz' }, async ({ page, context, server }) => {
    const works = server.onRooms;
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    server.onRooms = () => noConnection;
    server.onBooking = async (route) => {
      await context.setOffline(true);
      await noConnection(route);
    };
    await button(page, 'Book Birch').click();
    await expect(result(page, 'We do not know if Birch is yours')).toHaveAccessibleDescription(
      'We cannot reach the server. Look in Outlook before you go in or book another room. We check again when the connection is back.');
    server.onRooms = works;
    await context.setOffline(false);
    await outlast(page, result(page, 'Birch was not booked'));
    await expect(result(page, 'Birch was not booked')).toBeFocused();
    expect(server.bookings).toHaveLength(1);
  });
});

test('without a connection nothing can be booked, and the rows stay in place', { tag: '@AC-offline-cwgh' }, async ({ page, context, server }) => {
  const works = server.onRooms;
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  server.onRooms = () => noConnection;
  await context.setOffline(true);
  await expect(result(page, 'No connection')).toHaveAccessibleDescription(
    'You cannot book right now. These rooms were free at 14:10. The list loads again when the connection is back.');
  for (const name of allNames) await expect(button(page, `Book ${name}`)).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Book Birch').click({ force: true });
  const before = await button(page, 'Book Weeping Willow').boundingBox();
  server.onRooms = works;
  await context.setOffline(false);
  await expect(heading(page, 'The connection is back.')).toBeVisible();
  await expect(button(page, 'Book Birch')).not.toHaveAttribute('aria-disabled');
  expect(await button(page, 'Book Weeping Willow').boundingBox()).toEqual(before);
  expect(server.bookings).toHaveLength(0);
});

test.describe('a booking that is not answered is not forgotten', () => {
  test('after a reload, when the room is taken', { tag: '@AC-reloaded-rkut' }, async ({ page, server }) => {
    server.onBooking = never;
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await expect.poll(() => server.bookings.length).toBe(1);
    server.take('r-204');
    const works = server.onRooms;
    server.onRooms = (minutes) => later(500, works(minutes));
    await page.reload();
    const checking = result(page, 'No answer yet');
    await expect(checking).toBeFocused();
    await expect(checking).toHaveAccessibleDescription('The page was loaded again before the server answered. We are looking up if Birch is still free.');
    const unsure = result(page, 'We do not know if Birch is yours');
    await expect(unsure).toBeFocused();
    await expect(unsure).toHaveAccessibleDescription(/Birch is taken now, perhaps by you/);
    await page.reload();
    await expect(unsure).toBeFocused();
    await button(page, 'Back to the free rooms').click();
    await expect(names(page)).toHaveCount(6);
    await page.reload();
    await expect(names(page)).toHaveCount(6);
    expect(server.bookings).toHaveLength(1);
  });

  test('after a reload, when the room is still free', { tag: '@AC-waited-nf7b' }, async ({ page, server }) => {
    server.onBooking = never;
    await page.goto('/');
    await button(page, 'Book Birch').click();
    await expect.poll(() => server.bookings.length).toBe(1);
    await page.reload();
    await expect.poll(() => server.asked.length).toBeGreaterThan(1);
    for (let second = 0; second < 8; second += 1) await page.clock.runFor(1_000);
    await expect(result(page, 'No answer yet')).toBeVisible();
    await page.clock.runFor(4_000);
    await expect(result(page, 'Birch was not booked')).toBeFocused();
    expect(server.bookings).toHaveLength(1);
    server.onBooking = status(409);
    await button(page, 'Try Birch again').click();
    await expect(result(page, 'Birch is taken, perhaps by you')).toBeVisible();
    expect(server.bookings).toHaveLength(2);
  });

  test('and meanwhile the first sign stays closed', { tag: '@AC-alone-2a4f' }, async ({ page, server }) => {
    await haveBirch(page);
    server.onBooking = later(2_000, server.onBooking);
    await button(page, 'Book Maple').click();
    const show = button(page, 'Show Birch');
    await expect(show).toHaveAttribute('aria-disabled', 'true');
    await show.click({ force: true });
    await expect(result(page, 'Booked Birch Floor 2')).toHaveCount(0);
    await expect(button(page, 'Booking Maple')).toBeVisible();
    await expect(result(page, 'Booked Maple Floor 2')).toBeFocused();
    expect(server.bookings).toHaveLength(2);
  });

  test('when the person looks at the first room', { tag: '@AC-openq-ixu5' }, async ({ page, server }) => {
    await haveBirch(page);
    const works = server.onRooms;
    server.onBooking = noConnection;
    server.onRooms = () => noConnection;
    await button(page, 'Book Maple').click();
    const unsure = result(page, 'We do not know if Maple is yours');
    await expect(unsure).toHaveAccessibleDescription(/We cannot reach the server/);
    await button(page, 'Show Birch').click();
    await expect(result(page, 'Booked Birch Floor 2')).toBeFocused();
    await expect(button(page, 'Back to the free rooms')).toHaveCount(0);
    await page.reload();
    await expect(result(page, 'Booked Birch Floor 2')).toBeVisible();
    server.onRooms = (minutes) => later(300, works(minutes));
    server.take('r-205');
    await button(page, 'Back to Maple').click();
    await expect(result(page, 'No answer yet')).toBeFocused();
    await expect(button(page, 'Show Birch')).toHaveAttribute('aria-disabled', 'true');
    await expect(unsure).toHaveAccessibleDescription(/Maple is taken now, perhaps by you/);
    await expect(unsure).toBeFocused();
    expect(server.bookings).toHaveLength(2);
  });

  test('when the server refuses the look-up', { tag: '@AC-wifi-rnzo' }, async ({ page, server }) => {
    const works = server.onRooms;
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    server.onBooking = status(503);
    server.onRooms = () => status(401);
    await button(page, 'Book Birch').click();
    const unsure = result(page, 'We do not know if Birch is yours');
    await expect(unsure).toHaveAccessibleDescription(
      'The server does not know this device. Look in Outlook before you go in or book another room. Connect to the company Wi-Fi, then check again.',
    );
    await expect(page.getByText('Nothing was booked')).toHaveCount(0);
    await expect(button(page, 'Check again')).toBeVisible();
    server.onRooms = works;
    await page.clock.runFor(10_500);
    await expect(result(page, 'Birch was not booked')).toBeFocused();
  });
});
