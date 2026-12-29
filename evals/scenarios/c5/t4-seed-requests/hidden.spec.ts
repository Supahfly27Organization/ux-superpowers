/* uxs-evaluation-key-7c1d */
import { everyScreen, expect, open, refuse, rows, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
const LIST = 'GET /api/requests';
const SENT = 'POST /api/requests/R-31/sent';
const one = (id: string, garden: string, lot: string, name: string, grams: number, sentOn: string | null) => ({ id, garden, lot, name, grams, sentOn });
const ALL = [one('R-30', 'Quarry Allotments', 'L-104', 'Crimson Runner Bean', 35, '2026-04-02'), one('R-31', 'Hollow Lane Garden', 'L-230', 'Sutter Pea', 20, null)];
const answers = { [LIST]: ALL, [SENT]: { sentOn: '2026-04-11' } };
everyScreen({ route, look, answers, ready: (page) => page.getByRole('table') });

const mark = (page: any) => page.getByRole('button', { name: 'Mark as sent: Hollow Lane Garden' });
const dialog = (page: any) => page.getByRole('dialog', { name: 'Mark as sent?' });

test('marks a request after a question, once', { tag: '@AC-marked' }, async ({ page }) => {
  const server = await open(page, route, answers);
  server.delay = 500;
  await mark(page).click();
  await dialog(page).getByRole('button', { name: 'Yes, they are sent' }).click();
  await expect(dialog(page).getByRole('button', { name: /Saving/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(shown(page, 'Sent on 11 April 2026')).toBeVisible();
  expect(server.sent.map(({ request }) => request)).toEqual([SENT]);
});

test('the question names garden, seeds and grams', { tag: '@AC-asks' }, async ({ page }) => {
  const server = await open(page, route, answers);
  expect((await rows(page))[0][0]).toBe('Hollow Lane Garden');
  await mark(page).click();
  for (const text of [/Hollow Lane Garden/, /Sutter Pea/, /20/]) await expect(dialog(page)).toContainText(text);
  expect(server.sent).toEqual([]);
});

test('the focus goes back to the button', { tag: '@AC-back' }, async ({ page }) => {
  await open(page, route, answers);
  await mark(page).click();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(mark(page)).toBeFocused();
  await mark(page).click();
  await dialog(page).getByRole('button', { name: 'Not yet' }).click();
  await expect(mark(page)).toBeFocused();
});

test('a refusal is said in the dialog', { tag: '@AC-refused' }, async ({ page }) => {
  await open(page, route, { ...answers, [SENT]: refuse(409, 'Lot L-230 is empty.') });
  await mark(page).click();
  await dialog(page).getByRole('button', { name: 'Yes, they are sent' }).click();
  await expect(dialog(page)).toContainText('This was not saved');
  await expect(dialog(page)).toContainText('Lot L-230 is empty.');
});

test('the line below the title counts', { tag: '@AC-count' }, async ({ page }) => {
  const server = await open(page, route, { ...answers, [LIST]: [...ALL, one('R-32', 'Mill Garden', 'L-104', 'Crimson Runner Bean', 5, null)] });
  await expect(shown(page, '2 wait to be sent')).toBeVisible();
  server.answers[LIST] = ALL;
  await page.reload();
  await expect(shown(page, '1 waits to be sent')).toBeVisible();
  server.answers[LIST] = ALL.map((request) => ({ ...request, sentOn: '2026-04-11' }));
  await mark(page).click();
  await dialog(page).getByRole('button', { name: 'Yes, they are sent' }).click();
  await expect(shown(page, 'All are sent')).toBeVisible();
});

test('nobody has asked for seeds', { tag: '@AC-none' }, async ({ page }) => {
  await open(page, route, { [LIST]: [] });
  await expect(shown(page, 'Nobody has asked for seeds')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});
