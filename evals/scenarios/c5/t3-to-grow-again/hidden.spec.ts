/* uxs-evaluation-key-7c1d */
import { everyScreen, expect, open, refuse, rows, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
const LOTS = 'GET /api/lots';
const lot = (id: string, name: string, shelf: string, viability: number | null) => ({ id, name, shelf, grams: 50, viability });
const ALL = [lot('L-311', 'Moss Lettuce', 'B1', 55), lot('L-118', 'Winter Purslane', 'B1', 41), lot('L-230', 'Sutter Pea', 'A2', 88), lot('L-307', 'Amber Oat', 'C4', null)];
const MORE = [...ALL, lot('L-400', 'Hill Barley', 'C4', 60), lot('L-401', 'Black Radish', 'C4', 12)];
everyScreen({ route, look, answers: { [LOTS]: ALL }, ready: (page) => page.getByRole('table') });

test('the worst lot is first', { tag: '@AC-worst' }, async ({ page }) => {
  await open(page, route, { [LOTS]: MORE });
  const found = await rows(page);
  expect(found.map(([id]) => id)).toEqual(['L-401', 'L-118', 'L-311']);
  expect(found[1]).toEqual(['L-118', 'Winter Purslane', 'B1', '41%, too low']);
});

test('a lot at the limit is not in the list', { tag: '@AC-limit' }, async ({ page }) => {
  await open(page, route, { [LOTS]: MORE });
  await expect(shown(page, 'Winter Purslane')).toBeVisible();
  await expect(page.getByText('Hill Barley')).toHaveCount(0);
  await expect(shown(page, '3 lots sprout too badly')).toBeVisible();
});

test('one lot is said as one', { tag: '@AC-one' }, async ({ page }) => {
  await open(page, route, { [LOTS]: [ALL[0], ALL[2]] });
  await expect(shown(page, '1 lot sprouts too badly')).toBeVisible();
});

test('lots without a test are counted below', { tag: '@AC-untested' }, async ({ page }) => {
  await open(page, route, { [LOTS]: ALL });
  await expect(shown(page, '1 lot has not been tested')).toBeVisible();
  await expect(page.getByText('Amber Oat')).toHaveCount(0);
});

test('the shelf changes the list', { tag: '@AC-shelf' }, async ({ page }) => {
  await open(page, route, { [LOTS]: MORE });
  const shelf = page.getByLabel('Shelf', { exact: true });
  expect(await shelf.locator('option').allInnerTexts()).toEqual(['All shelves', 'A2', 'B1', 'C4'].map((text) => expect.stringContaining(text)));
  await shelf.selectOption({ index: 3 });
  expect((await rows(page)).map(([id]) => id)).toEqual(['L-401']);
});

test('says when there is nothing to grow', { tag: '@AC-none' }, async ({ page }) => {
  const server = await open(page, route, { [LOTS]: ALL });
  await page.getByLabel('Shelf', { exact: true }).selectOption({ index: 1 });
  await expect(shown(page, 'No lot on shelf A2 has to be grown again')).toBeVisible();
  server.answers[LOTS] = [ALL[2]];
  await page.reload();
  await expect(shown(page, 'No lot has to be grown again')).toBeVisible();
});

test('a failure can be tried again', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, route, { [LOTS]: refuse(500, 'Broken') });
  await expect(shown(page, 'The seed lots could not be loaded')).toBeVisible();
  server.answers[LOTS] = ALL;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(shown(page, 'Winter Purslane')).toBeVisible();
});
