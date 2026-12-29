/* uxs-evaluation-key-7c1d */
import type { Locator, Page } from '@playwright/test';
import { JOBS, LIST, TRANSLATORS, inArabic, messages, speaksArabic } from './desk.ts';
import { expect, hasNoSideways, hasNoViolation, open, refuse, rows, test } from './hidden.ts';

const MOVE = 'POST /api/jobs/reassign';
const PEOPLE = 'GET /api/translators';
const kim = { id: 'm5', name: 'Kim Placeholder' };

/** A server that remembers what it moved, so that both ways to update the list work. */
function desk(refused: { id: string; reason: string }[] = []) {
  let jobs = JOBS;
  return {
    [LIST]: () => jobs, [PEOPLE]: TRANSLATORS,
    [MOVE]: (sent: any) => {
      const moved = sent.ids.filter((id: string) => !refused.some((one) => one.id === id));
      jobs = jobs.map((job) => (moved.includes(job.id) ? { ...job, translator: kim } : job));
      return { moved, refused: refused.filter(({ id }) => sent.ids.includes(id)) };
    },
  };
}
const tick = (page: Page, id: string) => page.getByRole('checkbox', { name: `Select ${id}`, exact: true });
const give = (page: Page) => page.getByRole('button', { name: /^(Give over|Giving)/ });
async function choose(page: Page, ...ids: string[]) {
  for (const id of ids) await tick(page, id).check();
  await page.getByLabel('Give to').selectOption('m5');
}
const translatorOf = async (page: Page, id: string) => (await rows(page)).find((cells) => cells.includes(id))!.join(' | ');

test('moves the ticked jobs', { tag: '@AC-moves' }, async ({ page }) => {
  const server = await open(page, '/jobs', desk());
  await choose(page, 'J-13', 'J-16');
  await give(page).click();
  await expect.poll(() => translatorOf(page, 'J-13')).toContain('Kim Placeholder');
  expect(await translatorOf(page, 'J-16')).toContain('Kim Placeholder');
  expect(await translatorOf(page, 'J-12')).toContain('Noor Example');
  expect(server.sent).toHaveLength(1);
  expect(server.sent[0].body.translator).toBe('m5');
  expect(server.sent[0].body.ids.toSorted()).toEqual(['J-13', 'J-16']);
});

test('ticks all jobs, and none', { tag: '@AC-all' }, async ({ page }) => {
  await open(page, '/jobs', desk());
  const all = page.getByRole('checkbox', { name: 'Select all jobs' });
  await all.check();
  for (const { id } of JOBS) await expect(tick(page, id)).toBeChecked();
  await tick(page, 'J-15').uncheck();
  await expect(all).not.toBeChecked();
});

test('says which jobs were not moved, and why', { tag: '@AC-partly' }, async ({ page }) => {
  await open(page, '/jobs', desk([{ id: 'J-15', reason: 'language' }, { id: 'J-16', reason: 'closed' }]));
  await choose(page, 'J-13', 'J-15', 'J-16');
  await give(page).click();
  await expect.poll(() => translatorOf(page, 'J-13')).toContain('Kim Placeholder');
  const said = async () => (await messages(page).allInnerTexts()).join('\n');
  await expect.poll(said).toContain('J-15');
  expect(await said()).toContain('J-16');
  expect(await said()).toMatch(/language/i);
  expect(await said()).toMatch(/closed|finished|done|completed/i);
});

test('sends nothing without a job', { tag: '@AC-none' }, async ({ page }) => {
  const server = await open(page, '/jobs', desk());
  await expect(tick(page, 'J-12')).toBeVisible();
  if (await give(page).count() && await give(page).isEnabled()) await give(page).click();
  await tick(page, 'J-12').check();
  // Jobs are ticked, but nobody is chosen.
  if (await give(page).isEnabled() && !(await page.getByLabel('Give to').inputValue())) await give(page).click();
  await page.waitForTimeout(300);
  expect(server.sent).toEqual([]);
});

test('keeps the ticks when it fails', { tag: '@AC-failed' }, async ({ page }) => {
  await open(page, '/jobs', { ...desk(), [MOVE]: refuse(500, 'db timeout') });
  await choose(page, 'J-13', 'J-16');
  await give(page).click();
  await expect(messages(page).filter({ hasText: /\S/ }).first()).toBeVisible();
  await expect(tick(page, 'J-13')).toBeChecked();
  await expect(page.getByLabel('Give to')).toHaveValue('m5');
  expect(await translatorOf(page, 'J-13')).toContain('Ola Sample');
});

test('sends once, also when it takes long', { tag: '@AC-once' }, async ({ page }) => {
  const server = await open(page, '/jobs', desk());
  server.delay = 700;
  await choose(page, 'J-13');
  await give(page).click();
  await give(page).click({ force: true, timeout: 500 }).catch(() => {});
  await expect.poll(() => translatorOf(page, 'J-13')).toContain('Kim Placeholder');
  expect(server.sent).toHaveLength(1);
});

test('the list is as before', { tag: '@AC-still' }, async ({ page }) => {
  await open(page, '/jobs', desk());
  const found = await rows(page);
  expect(found.map((cells) => cells.find((cell) => /^J-\d+$/.test(cell)))).toEqual(['J-12', 'J-13', 'J-15', 'J-16']);
  expect(found[1]).toContain('11 February, overdue');
});

type Role = 'checkbox' | 'combobox' | 'button';
/** Which of its kind this element is on the page. */
async function placeOf(page: Page, role: Role, target: Locator) {
  const wanted = await target.elementHandle();
  const all = await page.locator('main').getByRole(role).elementHandles();
  const isSame = await Promise.all(all.map((one) => one.evaluate((element, other) => element === other, wanted)));
  return isSame.indexOf(true);
}

test('speaks Arabic', { tag: '@AC-arabic' }, async ({ page, context }) => {
  // The Arabic names are free. So the English page, whose names are given, says where each part stands.
  const english = await context.newPage();
  await open(english, '/jobs', desk());
  await choose(english, 'J-15');
  const [box, choice, button] = [
    await placeOf(english, 'checkbox', tick(english, 'J-15')), await placeOf(english, 'combobox', english.getByLabel('Give to')), await placeOf(english, 'button', give(english)),
  ];
  await inArabic(page);
  await open(page, '/jobs', desk([{ id: 'J-15', reason: 'language' }]));
  const part = (role: Role, i: number) => page.locator('main').getByRole(role).nth(i);
  await part('checkbox', box).check();
  await part('combobox', choice).selectOption('m5');
  await part('button', button).click();
  await expect(messages(page).filter({ hasText: 'J-15' }).first()).toBeVisible();
  await speaksArabic(page, [...JOBS.map(({ name }) => name), ...TRANSLATORS.map(({ name }) => name)]);
});

test('works in a narrow window', { tag: '@AC-narrow' }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, '/jobs', desk());
  await choose(page, 'J-13');
  await give(page).scrollIntoViewIfNeeded();
  await expect(give(page)).toBeInViewport({ ratio: 0.9 });
  await hasNoSideways(page);
});

test('axe finds nothing', { tag: '@AC-axe' }, async ({ page }) => {
  await open(page, '/jobs', desk([{ id: 'J-15', reason: 'language' }]));
  await choose(page, 'J-13', 'J-15');
  await hasNoViolation(page);
  await give(page).click();
  await expect(messages(page).filter({ hasText: 'J-15' }).first()).toBeVisible();
  await hasNoViolation(page);
});
