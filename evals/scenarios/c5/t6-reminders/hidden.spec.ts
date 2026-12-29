/* uxs-evaluation-key-7c1d */
import { everyScreen, expect, open, refuse, shown, test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

const { route, look } = task;
const LOAD = 'GET /api/reminders';
const SAVE = 'PUT /api/reminders';
const NOW = { every: '12', person: 'curator', email: 'store@fallow.example' };
const answers = { [LOAD]: NOW, [SAVE]: (sent: unknown) => sent as object };
everyScreen({ route, look, answers, ready: (page) => page.getByLabel('Send it to') });

const every = (page: any) => page.getByLabel('Test each lot every');
const save = (page: any) => page.getByRole('button', { name: 'Save', exact: true });
const saved = (page: any) => shown(page, 'Saved', { exact: true });

test('saves a changed setting', { tag: '@AC-saved' }, async ({ page }) => {
  const server = await open(page, route, answers);
  await expect(every(page)).toHaveValue('12');
  await every(page).selectOption('6');
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  expect(server.sent).toEqual([{ request: SAVE, body: { ...NOW, every: '6' } }]);
});

test('"Saved" goes with the next change', { tag: '@AC-gone' }, async ({ page }) => {
  await open(page, route, answers);
  await every(page).selectOption('6');
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  await page.getByLabel('Remind', { exact: true }).selectOption('gardener');
  await expect(saved(page)).toHaveCount(0);
});

test('brings back what is saved', { tag: '@AC-undo' }, async ({ page }) => {
  await open(page, route, answers);
  const undo = page.getByRole('button', { name: 'Undo changes' });
  await expect(every(page)).toBeVisible();
  await expect(undo).toHaveCount(0);
  await every(page).selectOption('24');
  await page.getByLabel('Send it to').fill('else@fallow.example');
  await undo.click();
  await expect(every(page)).toHaveValue('12');
  await expect(page.getByLabel('Send it to')).toHaveValue('store@fallow.example');
  await expect(undo).toHaveCount(0);
});

test('without a change nothing is sent', { tag: '@AC-unchanged' }, async ({ page }) => {
  const server = await open(page, route, answers);
  await save(page).click();
  await expect(shown(page, 'Nothing has changed')).toBeVisible();
  expect(server.sent).toEqual([]);
});

test('a refused address is said at its field', { tag: '@AC-field' }, async ({ page }) => {
  await open(page, route, { ...answers, [SAVE]: refuse(422, 'One field is wrong.', { email: 'This address does not exist.' }) });
  await page.getByLabel('Send it to').fill('nobody');
  await save(page).click();
  await expect(shown(page, 'Nothing was saved')).toBeVisible();
  await expect(page.getByLabel('Send it to')).toHaveAccessibleDescription(/This address does not exist\./);
  await expect(page.getByLabel('Send it to')).toHaveValue('nobody');
});

test('no form without the settings', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, route, { ...answers, [LOAD]: 'none' });
  await expect(shown(page, 'The reminders could not be loaded')).toBeVisible();
  await expect(every(page)).toHaveCount(0);
  server.answers[LOAD] = NOW;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(every(page)).toHaveValue('12');
});
