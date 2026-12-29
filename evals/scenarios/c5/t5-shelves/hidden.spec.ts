/* uxs-evaluation-key-7c1d */
import { everyScreen, expect, open, refuse, rows, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
const LIST = 'GET /api/shelves';
const shelf = (id: string, lots: number, places: number, celsius: number | null) => ({ id, lots, places, celsius });
const ALL = [shelf('A2', 18, 24, 4.1), shelf('B1', 24, 24, 4.3), shelf('C4', 6, 18, 9.6), shelf('D1', 11, 30, null)];
everyScreen({ route, look, answers: { [LIST]: ALL }, ready: (page) => page.getByRole('table') });

test('a shelf that is too warm is said twice', { tag: '@AC-warm' }, async ({ page }) => {
  await open(page, route, { [LIST]: [...ALL, shelf('E5', 1, 9, 12)] });
  await expect(shown(page, 'Shelf C4 is too warm')).toBeVisible();
  await expect(shown(page, 'Shelf E5 is too warm')).toBeVisible();
  expect((await rows(page))[2].at(-1)).toBe('9.6 °C, too warm');
});

test('6 °C is too warm, and 5.9 °C is not', { tag: '@AC-six' }, async ({ page }) => {
  await open(page, route, { [LIST]: [shelf('A1', 1, 5, 5.9), shelf('A2', 1, 5, 6)] });
  await expect(shown(page, 'Shelf A2 is too warm')).toBeVisible();
  await expect(page.getByText('Shelf A1 is too warm')).toHaveCount(0);
});

test('adds up the free places', { tag: '@AC-sum' }, async ({ page }) => {
  await open(page, route, { [LIST]: [shelf('A2', 4, 10, 4), shelf('B1', 7, 9, 4), shelf('C1', 5, 5, 4)] });
  await expect(shown(page, '3 shelves, 8 places free')).toBeVisible();
});

test('a shelf without a free place is full', { tag: '@AC-full' }, async ({ page }) => {
  await open(page, route, { [LIST]: ALL });
  const found = await rows(page);
  expect(found[1][2]).toBe('Full');
  expect(found[0][2]).toBe('6');
});

test('a sensor that does not answer is no 0', { tag: '@AC-reading' }, async ({ page }) => {
  await open(page, route, { [LIST]: ALL });
  expect((await rows(page))[3].at(-1)).toBe('No reading');
  await expect(page.getByText('Shelf D1 is too warm')).toHaveCount(0);
});

test('numbers stand at the right edge', { tag: '@AC-right' }, async ({ page }) => {
  await open(page, route, { [LIST]: ALL });
  for (const column of [2, 3, 4]) await expect(page.locator(`tbody tr:first-child > :nth-child(${column})`)).toHaveCSS('text-align', /^(end|right)$/);
});

test('a failure can be tried again', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, route, { [LIST]: refuse(503, 'Later') });
  await expect(shown(page, 'The shelves could not be loaded')).toBeVisible();
  server.answers[LIST] = [];
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(shown(page, 'There are no shelves yet')).toBeVisible();
});
