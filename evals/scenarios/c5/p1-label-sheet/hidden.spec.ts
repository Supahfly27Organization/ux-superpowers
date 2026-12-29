/* uxs-evaluation-key-7c1d */
import { BEAN, LOT, RADISH } from './lots.ts';
import { everyScreen, expect, open, refuse, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
everyScreen({ route, look, answers: { [LOT]: BEAN }, ready: (page) => page.getByRole('button', { name: 'Show the sheet' }) });

const count = (page: any) => page.getByLabel('How many labels');
const show = (page: any) => page.getByRole('button', { name: 'Show the sheet' }).click();

test('as many labels as asked for', { tag: '@AC-sheet' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH });
  await expect(count(page)).toHaveValue('12');
  await expect(page.getByRole('list', { name: 'Sheet' })).toHaveCount(0);
  await count(page).fill('3');
  await show(page);
  const labels = page.getByRole('list', { name: 'Sheet' }).getByRole('listitem');
  await expect(labels).toHaveCount(3);
  await expect(labels.nth(2)).toContainText('L-104');
  await expect(labels.nth(2)).toContainText('Black Radish');
});

test('refuses a number that does not fit', { tag: '@AC-refuses' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH });
  for (const wrong of ['0', '25', '']) {
    await count(page).fill(wrong);
    await show(page);
    await expect(count(page)).toHaveAccessibleDescription(/Give a number from 1 to 24\./);
    await expect(page.getByRole('list', { name: 'Sheet' })).toHaveCount(0);
  }
});

test('the focus goes back to the field', { tag: '@AC-focus' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH });
  await count(page).fill('99');
  await show(page);
  await expect(count(page)).toBeFocused();
});

test('says that the lot could not be loaded', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, route, { [LOT]: refuse(500, 'Broken') });
  await expect(shown(page, 'could not be loaded')).toBeVisible();
  server.answers[LOT] = RADISH;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(count(page)).toBeVisible();
});
