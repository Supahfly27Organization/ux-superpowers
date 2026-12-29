/* uxs-evaluation-key-7c1d */
import { JOBS, LIST, inArabic, speaksArabic } from './desk.ts';
import { expect, hasNoSideways, hasNoViolation, open, rows, shown, test } from './hidden.ts';

const only = (page: any) => page.getByRole('checkbox', { name: 'Only overdue' });

test('leaves only the overdue jobs', { tag: '@AC-only' }, async ({ page }) => {
  await open(page, '/jobs', { [LIST]: JOBS });
  await only(page).check();
  expect((await rows(page)).map(([id]) => id)).toEqual(['J-13', 'J-16']);
  await only(page).uncheck();
  expect(await rows(page)).toHaveLength(4);
});

test('says how many there are', { tag: '@AC-count' }, async ({ page }) => {
  await open(page, '/jobs', { [LIST]: JOBS });
  await only(page).check();
  await expect.poll(() => page.locator('main').evaluate((main) => {
    const copy = main.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('tbody').forEach((body) => body.remove());
    return copy.textContent;
  })).toMatch(/(?<!\d)2(?!\d)/);
});

test('says when none is overdue', { tag: '@AC-none' }, async ({ page }) => {
  await open(page, '/jobs', { [LIST]: [JOBS[0]] });
  await expect(shown(page, 'Harbour rules')).toBeVisible();
  if (await only(page).isEnabled()) await only(page).check();
  await expect(page.locator('main')).toContainText(/no .*overdue|none|nothing|0/i);
});

test('the list is as before', { tag: '@AC-still' }, async ({ page }) => {
  await open(page, '/jobs', { [LIST]: JOBS });
  const found = await rows(page);
  expect(found.map(([id]) => id)).toEqual(['J-12', 'J-13', 'J-15', 'J-16']);
  expect(found[1]).toContain('11 February, overdue');
});

test('speaks Arabic', { tag: '@AC-arabic' }, async ({ page }) => {
  await inArabic(page);
  await open(page, '/jobs', { [LIST]: JOBS });
  await page.getByRole('checkbox').first().check();
  await speaksArabic(page, JOBS.flatMap(({ name, translator }) => [name, translator?.name ?? '']).filter(Boolean));
});

test('works in a narrow window', { tag: '@AC-narrow' }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, '/jobs', { [LIST]: JOBS });
  await only(page).check();
  await hasNoSideways(page);
});

test('axe finds nothing', { tag: '@AC-axe' }, async ({ page }) => {
  await open(page, '/jobs', { [LIST]: JOBS });
  await only(page).check();
  await hasNoViolation(page);
});
