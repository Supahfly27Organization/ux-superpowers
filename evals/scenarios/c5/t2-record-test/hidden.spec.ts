/* uxs-evaluation-key-7c1d */
import type { Page } from '@playwright/test';
import { BEAN, LOT, RADISH } from './lots.ts';
import { everyScreen, expect, open, refuse, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
const SEND = 'POST /api/lots/L-104/tests';
everyScreen({ route, look, answers: { [LOT]: BEAN }, ready: (page) => page.getByLabel('Seeds sown') });

async function fill(page: Page, date: string, sown: string, sprouted: string) {
  const field = page.getByLabel('Date');
  // A date field takes ISO dates. A text field gets the same.
  await field.fill(date);
  await page.getByLabel('Seeds sown').fill(sown);
  await page.getByLabel('Seeds sprouted').fill(sprouted);
}
const save = (page: Page) => page.getByRole('button', { name: /^(Save the test|Saving)/ });

test('sends one test, with numbers and an ISO date', { tag: '@AC-once' }, async ({ page }) => {
  const server = await open(page, route, { [LOT]: RADISH, [SEND]: { viability: 80 } });
  server.delay = 600;
  await fill(page, '2026-04-02', '50', '40');
  await save(page).click();
  await expect(page.getByRole('button', { name: /Saving/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(shown(page, 'The test was saved')).toBeVisible();
  expect(server.sent).toEqual([{ request: SEND, body: { date: '2026-04-02', sown: 50, sprouted: 40 } }]);
});

test('shows the new viability, in place of the form', { tag: '@AC-saved' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH, [SEND]: { viability: 80 } });
  await fill(page, '2026-04-02', '50', '40');
  await save(page).click();
  await expect(shown(page, '80%')).toBeVisible();
  await expect(page.getByLabel('Seeds sown')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to the lot' }).or(page.getByRole('button', { name: 'Back to the lot' })).click();
  await expect(page).toHaveURL(/#\/lots\/L-104$/);
});

test('says when the new viability is too low', { tag: '@AC-low' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH, [SEND]: { viability: 31 } });
  await fill(page, '2026-04-02', '50', '15');
  await save(page).click();
  await expect(shown(page, '31%, too low')).toBeVisible();
});

test('each error stands at its field', { tag: '@AC-errors' }, async ({ page }) => {
  const server = await open(page, route, { [LOT]: RADISH, [SEND]: { viability: 80 } });
  await expect(page.getByLabel('Seeds sown')).toHaveValue('');
  await save(page).click();
  await expect(page.getByLabel('Date')).toHaveAccessibleDescription(/Give the date\./);
  await expect(page.getByLabel('Seeds sown')).toHaveAccessibleDescription(/Give the number of seeds sown\./);
  await fill(page, '2026-04-02', '20', '21');
  await save(page).click();
  await expect(page.getByLabel('Seeds sprouted')).toHaveAccessibleDescription(/Not more than were sown\./);
  expect(server.sent).toEqual([]);
});

test('the focus goes to the first field with an error', { tag: '@AC-focus' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH });
  await fill(page, '2026-04-02', '', '');
  await save(page).click();
  await expect(page.getByLabel('Seeds sown')).toBeFocused();
});

test('keeps what was typed when the server refuses', { tag: '@AC-kept' }, async ({ page }) => {
  await open(page, route, { [LOT]: RADISH, [SEND]: refuse(409, 'A test with this date exists.') });
  await fill(page, '2026-04-02', '50', '40');
  await save(page).click();
  await expect(shown(page, 'The test was not saved')).toBeVisible();
  await expect(shown(page, 'A test with this date exists.')).toBeVisible();
  await expect(page.getByLabel('Seeds sprouted')).toHaveValue('40');
});
