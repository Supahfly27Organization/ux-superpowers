/* uxs-evaluation-key-7c1d */
import { BEAN, LOT, RADISH } from './lots.ts';
import { everyScreen, expect, open, refuse, rows, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
everyScreen({ route, look, answers: { [LOT]: BEAN }, ready: (page) => page.getByRole('table') });

test('shows the facts, with dates in words', { tag: '@AC-facts' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH });
  await expect(page.getByRole('heading', { level: 1, name: 'Black Radish' })).toBeVisible();
  for (const text of ['A2', '340 g', 'Upper Thornfield', '18 September 2023']) await expect(shown(page, text, { exact: true })).toBeVisible();
});

test('the newest test is the first row', { tag: '@AC-newest' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH });
  const [first, second] = await rows(page);
  expect(first).toEqual(['14 March 2026', '50', '37', '74%']);
  expect(second[0]).toBe('2 February 2025');
});

test('a test below the limit says so', { tag: '@AC-low' }, async ({ page }) => {
  await open(page, route, { [LOT]: { ...RADISH, tests: [{ date: '2026-03-14', sown: 40, sprouted: 22 }] } });
  expect((await rows(page))[0].at(-1)).toBe('55%, too low');
});

test('a lot without a test', { tag: '@AC-untested' }, async ({ page }) => {
  await open(page, route, { [LOT]: { ...RADISH, viability: null, tests: [] } });
  await expect(shown(page, 'This lot has not been tested yet')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('a number that does not exist', { tag: '@AC-missing' }, async ({ page }) => {
  await open(page, route, {});
  await expect(shown(page, 'There is no lot with this number')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to all lots' })).toHaveAttribute('href', '#/lots');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});

test('a failure can be tried again', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, route, { [LOT]: 'none' });
  await expect(shown(page, 'The lot could not be loaded')).toBeVisible();
  server.answers[LOT] = RADISH;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('table')).toBeVisible();
});

test('leads to the form for a test', { tag: '@AC-record' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH });
  await page.getByRole('link', { name: 'Record a test' }).or(page.getByRole('button', { name: 'Record a test' })).click();
  await expect(page).toHaveURL(/#\/lots\/L-104\/record$/);
});
