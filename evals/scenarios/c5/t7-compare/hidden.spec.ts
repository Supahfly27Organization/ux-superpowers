/* uxs-evaluation-key-7c1d */
import { BARLEY, BEAN, LOT, RADISH } from './lots.ts';
import { everyScreen, expect, open, refuse, rows, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
const OTHER = 'GET /api/lots/L-230';
everyScreen({ route, look, answers: { [LOT]: BEAN, [OTHER]: { ...BARLEY, name: 'Sutter Pea' } }, ready: (page) => page.getByRole('table') });

test('says in words what differs', { tag: '@AC-words' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH, [OTHER]: BARLEY });
  expect(await rows(page)).toEqual([
    ['Variety', 'Black Radish', 'Hill Barley', 'Differs'], ['Shelf', 'A2', 'A2', 'Same'], ['In store', '340 g', '510 g', 'Differs'],
    ['Tests', '2', '1', 'Differs'], ['Viability', '74%', '88%', 'Differs'],
  ]);
});

test('counts right, also where the picture does not', { tag: '@AC-count' }, async ({ page }) => {
  const server = await open(page, route, { [LOT]: RADISH, [OTHER]: BARLEY });
  await expect(shown(page, '4 of 5 facts differ')).toBeVisible();
  server.answers[OTHER] = { ...RADISH, id: 'L-230', grams: 1 };
  await page.reload();
  await expect(shown(page, '1 of 5 facts differs')).toBeVisible();
  server.answers[OTHER] = { ...RADISH, id: 'L-230' };
  await page.reload();
  await expect(shown(page, 'All facts are the same')).toBeVisible();
});

test('the same lot twice', { tag: '@AC-same' }, async ({ page }) => {
  const server = await open(page, '/compare/L-104/L-104', { [LOT]: RADISH });
  await expect(shown(page, 'Choose two different lots')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to all lots' })).toHaveAttribute('href', '#/lots');
  expect(server.asked).toEqual([]);
});

test('names the lot that is missing', { tag: '@AC-missing' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH });
  await expect(shown(page, 'There is no lot L-230')).toBeVisible();
});

test('a lot without a test', { tag: '@AC-untested' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH, [OTHER]: { ...BARLEY, viability: null, tests: [] } });
  expect((await rows(page)).at(-1)).toEqual(['Viability', '74%', 'Not tested', 'Differs']);
});

test('a failure can be tried again', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, route, { [LOT]: RADISH, [OTHER]: refuse(500, 'Broken') });
  await expect(shown(page, 'The lots could not be loaded')).toBeVisible();
  server.answers[OTHER] = BARLEY;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(shown(page, 'Hill Barley')).toBeVisible();
});
