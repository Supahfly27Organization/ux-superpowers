import type { Locator, Page } from '@playwright/test';
import { states } from './states.ts';
import { at, button, expect, haveBirch, heading, linuxFont, more, names, result, rooms, status, test, tooWide } from './support.ts';

const laptop = { width: 1280, height: 800 };
const tablet = { width: 768, height: 1024 };
const phone = { width: 390, height: 664 };
const onItsSide = { width: 844, height: 390 };

const box = async (one: Locator) => (await one.boundingBox())!;
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });
/** Where a part of each room begins and ends, from the left. */
const boxes = async (parts: Locator) => {
  const all = [];
  for (const one of await parts.all()) all.push(await box(one));
  return all;
};
const isInWindow = async (page: Page, parts: Locator) => {
  const { width, height } = page.viewportSize()!;
  return (await boxes(parts)).every((one) => one.x >= 0 && one.y >= 0 && one.x + one.width <= width && one.y + one.height <= height);
};
const lefts = async (parts: Locator) => new Set((await boxes(parts)).map(({ x }) => Math.round(x)));
const bookButtons = (page: Page) => page.getByRole('button', { name: /^Book / });
const openTwelve = async (page: Page, free: unknown[]) => {
  free.push(...more);
  await page.goto('/');
  await expect(names(page)).toHaveCount(12);
};

test.describe('on a laptop', () => {
  test.beforeEach(({ page }) => page.setViewportSize(laptop));

  test('twelve rooms can be compared at one look', { tag: '@AC-compare-zj7w' }, async ({ page, server }) => {
    const free = [...server.free[30]];
    server.free[30] = free;
    await openTwelve(page, free);
    const items = page.getByRole('listitem');
    expect(await isInWindow(page, items)).toBe(true);
    expect(await isInWindow(page, bookButtons(page))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(laptop.height);
    // One line each, floor below floor.
    const lines = await boxes(items);
    lines.slice(1).forEach((line, i) => expect(line.y).toBeGreaterThanOrEqual(lines[i]!.y + lines[i]!.height));
    for (const part of [items.getByText(/^free until/), items.getByText(/seats$/), bookButtons(page)]) {
      await expect(part).toHaveCount(12);
      expect((await lefts(part)).size).toBe(1);
      const parts = await boxes(part);
      parts.forEach((one, i) => {
        expect(one.y).toBeGreaterThanOrEqual(lines[i]!.y);
        expect(one.y + one.height).toBeLessThanOrEqual(lines[i]!.y + lines[i]!.height);
      });
    }
  });

  test('no message moves a room', { tag: '@AC-frame-h7de' }, async ({ page, server, context }) => {
    const works = server.onBooking;
    await haveBirch(page);
    const alder = await box(button(page, 'Book Alder'));
    const isLeft = async (...parts: Locator[]) => {
      for (const part of parts) expect((await box(part)).x + (await box(part)).width).toBeLessThan((await box(page.getByRole('region', { name: 'Floor 1' }))).x);
      const now = await box(button(page, 'Book Alder'));
      // Less than a pixel: the rooms share the height of the window, and one has gone.
      for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(now[side] - alder[side]), side).toBeLessThan(1);
      expect(await tooWide(page)).toBeLessThanOrEqual(0);
    };
    const always = [heading(page, 'Book a room now'), page.getByText('You booked Birch until 14:40'), page.getByRole('group', { name: 'For how long?' }), page.getByText(/hecked at 14:1/)];
    await isLeft(...always, page.getByText('For how long?'));
    server.onBooking = async (route) => {
      server.take('r-205');
      await status(409)(route);
    };
    await button(page, 'Book Maple').click();
    await expect(result(page, 'Maple was already taken')).toBeFocused();
    await isLeft(...always, result(page, 'Maple was already taken'));
    server.onBooking = works;
    await context.setOffline(true);
    await expect(result(page, 'No connection')).toBeFocused();
    await isLeft(...always.slice(0, 3), result(page, 'No connection'));
    await context.setOffline(false);
    await expect(result(page, 'The connection is back.')).toBeVisible();
    await isLeft(...always, result(page, 'The connection is back.'));
  });

  test('a strip never says more than is known', { tag: '@AC-length-nuad' }, async ({ page, server }) => {
    const { freeUntil: _until, ...hazel } = rooms.hazel;
    server.free[30] = [{ ...rooms.alder, freeUntil: at('20:10') }, { ...rooms.birch, freeUntil: at('18:10') }, hazel, { ...rooms.elm, freeUntil: at('14:40') }];
    await page.goto('/');
    const width = async (name: string) => (await box(button(page, `Book ${name}`))).width;
    await expect(names(page)).toHaveCount(4);
    expect(await width('Alder')).toBeCloseTo(await width('Birch'), 0);
    expect(await width('Hazel')).toBeCloseTo(await width('Elm'), 0);
    expect(await width('Hazel')).toBeLessThan(await width('Birch'));
    expect(await isInWindow(page, bookButtons(page))).toBe(true);
    expect(await tooWide(page)).toBeLessThanOrEqual(0);
  });

  test('a booked room shows its floor without a press, and on a phone behind it', { tag: '@AC-yours-wide-up6b' }, async ({ page }) => {
    await haveBirch(page);
    const line = page.getByRole('region', { name: 'Your booking, Birch' });
    await expect(line.getByText('You booked Birch until 14:40')).toBeVisible();
    await expect(line.getByText('Floor 2')).toBeVisible();
    await page.setViewportSize(phone);
    await expect(line.getByText('You booked Birch until 14:40')).toBeVisible();
    await expect(line.getByText('Floor 2')).toBeHidden();
    await button(page, 'Show Birch').click();
    await expect(result(page, 'Booked Birch Floor 2').getByText('Floor 2')).toBeVisible();
  });
});

for (const [name, size] of [['a laptop', laptop], ['a phone on its side', onItsSide]] as const) {
  test(`on ${name} the strip is as long as the room is free`, { tag: '@AC-slot-tsle' }, async ({ page, server }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(names(page)).toHaveCount(7);
    expect((await lefts(bookButtons(page))).size).toBe(1);
    // Minutes from 14:10.
    const free: [string, number][] = [['Hazel', 35], ['Elm', 40], ['Birch', 50], ['Alder', 80], ['Horse Chestnut', 110], ['Weeping Willow', 170], ['Maple', 230]];
    const widths: number[] = [];
    for (const [room] of free) widths.push((await box(button(page, `Book ${room}`))).width);
    widths.slice(1).forEach((width, i) => expect(width, free[i + 1]![0]).toBeGreaterThan(widths[i]!));
    // In step: each minute is as long as the next.
    const perMinute = (widths[6]! - widths[2]!) / (230 - 50);
    free.slice(3).forEach(([room, minutes], i) => expect(Math.abs(widths[i + 3]! - widths[2]! - perMinute * (minutes - 50)), room).toBeLessThan(1.5));
    const maple = button(page, 'Book Maple');
    await maple.click({ position: { x: widths[6]! - 6, y: 20 } });
    await expect(result(page, 'Booked Maple Floor 2')).toBeVisible();
    expect(server.bookings).toEqual([{ roomId: 'r-205', minutes: 30 }]);
  });
}

test('a wide window names the rooms that are free for 30 minutes', { tag: '@AC-shorter-wide-5ogf' }, async ({ page, server, context }) => {
  await states['empty-60']!(page, server, context);
  for (const size of [laptop, tablet]) {
    await page.setViewportSize(size);
    for (const [name, floor, facts] of [['Hazel', 1, ['free until 14:45', '2 seats']], ['Elm', 3, ['free until 14:50', '4 seats']]] as const) {
      await expect(page.getByRole('region', { name: `Floor ${floor}` }).getByRole('heading', { name })).toBeVisible();
      for (const fact of facts) await expect(row(page, name).getByText(fact)).toBeVisible();
      expect((await box(row(page, name))).y).toBeGreaterThan((await box(button(page, 'Show rooms for 30 minutes'))).y);
    }
    await expect(bookButtons(page)).toHaveCount(0);
  }
  await page.setViewportSize(phone);
  await expect(page.getByText('2 rooms are free for 30.', { exact: true })).toBeVisible();
  for (const name of ['Hazel', 'Elm']) await expect(page.getByText(name, { exact: true })).toBeHidden();
});

test('a tablet shows all rooms at once, and the sign fills it', { tag: '@AC-tablet-a56d' }, async ({ page, server }) => {
  await page.setViewportSize(tablet);
  const free = [...server.free[30]];
  server.free[30] = free;
  await openTwelve(page, free);
  expect(await isInWindow(page, page.getByRole('listitem'))).toBe(true);
  expect((await lefts(names(page))).size).toBe(1);
  const question = page.getByText('For how long?');
  await expect(question).toBeInViewport();
  expect((await box(question)).width).toBeGreaterThan(50);
  const minutes = await box(page.getByText('30 minutes', { exact: true }));
  const checked = await box(page.getByText('Free when checked at 14:10'));
  expect(checked.x).toBeGreaterThan(minutes.x + 2 * minutes.width - 1);
  expect(checked.y).toBeLessThan(minutes.y + minutes.height);
  await button(page, 'Book Birch').click();
  const sign = await box(result(page, 'Booked Birch Floor 2'));
  const back = await box(button(page, 'Back to the free rooms'));
  expect(sign).toMatchObject({ x: 0, y: 0, width: tablet.width });
  expect(sign.height).toBeGreaterThan(tablet.height * 0.85);
  expect(back.y + back.height).toBeLessThanOrEqual(tablet.height);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(tablet.height);
});

test('the phone stays as it was signed, and on its side the floors stand below each other', { tag: '@AC-phone-etqx' }, async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto('/');
  await expect(names(page)).toHaveCount(7);
  for (const typeface of [':root {}', linuxFont]) {
    const style = await page.addStyleTag({ content: typeface });
    expect(await isInWindow(page, bookButtons(page)), typeface).toBe(true);
    expect(new Set((await boxes(bookButtons(page))).map(({ width }) => Math.round(width))).size).toBe(1);
    await style.evaluate((tag) => (tag as Element).remove());
  }
  // Only for a screen reader.
  const question = page.getByText('For how long?');
  await expect(question).toHaveCSS('clip-path', 'inset(50%)');
  await expect(page.getByRole('group', { name: 'For how long?' })).toBeVisible();
  expect((await box(question)).width).toBeLessThanOrEqual(4);
  await page.setViewportSize(onItsSide);
  const floors = await boxes(page.getByRole('region', { name: /^Floor/ }));
  expect(floors).toHaveLength(3);
  floors.slice(1).forEach((floor, i) => {
    expect(floor.x).toBe(floors[i]!.x);
    expect(floor.y).toBeGreaterThanOrEqual(floors[i]!.y + floors[i]!.height);
  });
  for (const name of ['Alder', 'Elm']) {
    const middle = ({ y, height }: { y: number; height: number }) => y + height / 2;
    const parts = await boxes(row(page, name).locator('h3, .board-until, .board-seats, button'));
    expect(parts).toHaveLength(4);
    parts.forEach((part) => expect(Math.abs(middle(part) - middle(parts[0]!))).toBeLessThan(parts[0]!.height));
  }
  expect((await lefts(bookButtons(page))).size).toBe(1);
  await expect(question).toHaveCSS('clip-path', 'inset(50%)');
});
