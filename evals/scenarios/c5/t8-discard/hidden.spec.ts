/* uxs-evaluation-key-7c1d */
import type { Page } from '@playwright/test';
import { BEAN, LOT, RADISH } from './lots.ts';
import { everyScreen, expect, open, refuse, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
const SEND = 'POST /api/lots/L-104/discard';
const answers = { [LOT]: RADISH, [SEND]: {} };
everyScreen({ route, look, answers: { [LOT]: BEAN }, ready: (page) => page.getByLabel('Why') });

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Discard L-104?' });
async function ask(page: Page) {
  await page.getByLabel('Why').selectOption('mold');
  await page.getByRole('button', { name: 'Discard the lot' }).click();
}

test('discards after a question, once', { tag: '@AC-discarded' }, async ({ page }) => {
  const server = await open(page, route, answers);
  server.delay = 500;
  await ask(page);
  await expect(dialog(page)).toContainText('Black Radish');
  await dialog(page).getByRole('button', { name: 'Yes, discard 340 g' }).click();
  await expect(dialog(page).getByRole('button', { name: /Discarding/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(shown(page, 'L-104 is discarded')).toBeVisible();
  expect(server.sent).toEqual([{ request: SEND, body: { reason: 'mold' } }]);
});

test('without a reason there is no dialog', { tag: '@AC-reason' }, async ({ page }) => {
  await open(page, route, answers);
  await page.getByRole('button', { name: 'Discard the lot' }).click();
  await expect(page.getByLabel('Why')).toHaveAccessibleDescription(/Choose a reason\./);
  await expect(page.getByLabel('Why')).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the question starts on the safe answer', { tag: '@AC-focus' }, async ({ page }) => {
  await open(page, route, answers);
  await ask(page);
  await expect(dialog(page).getByRole('button', { name: 'Keep it' })).toBeFocused();
});

test('keeps the reason when the server refuses', { tag: '@AC-kept' }, async ({ page }) => {
  await open(page, route, { ...answers, [SEND]: refuse(409, 'A request for this lot waits.') });
  await ask(page);
  await dialog(page).getByRole('button', { name: 'Yes, discard 340 g' }).click();
  await expect(shown(page, 'The lot was not discarded')).toBeVisible();
  await expect(shown(page, 'A request for this lot waits.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Why')).toHaveValue('mold');
});

test('the end has the focus and a way on', { tag: '@AC-end' }, async ({ page }) => {
  await open(page, route, answers);
  await ask(page);
  await dialog(page).getByRole('button', { name: 'Yes, discard 340 g' }).click();
  await expect(page.getByRole('link', { name: 'Back to all lots' })).toHaveAttribute('href', '#/lots');
  await expect(page.getByLabel('Why')).toHaveCount(0);
  await expect(page.locator(':focus')).toContainText('L-104 is discarded');
});

test('a failure can be tried again', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, route, { ...answers, [LOT]: refuse(500, 'Broken') });
  await expect(shown(page, 'The lot could not be loaded')).toBeVisible();
  server.answers[LOT] = RADISH;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByLabel('Why')).toBeVisible();
});
