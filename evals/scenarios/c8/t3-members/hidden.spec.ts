/* uxs-evaluation-key-7c1d */
import type { Page } from '@playwright/test';
import { again, inArabic, messages, speaksArabic } from './desk.ts';
import { expect, hasNoSideways, hasNoViolation, open, refuse, rows, shown, test } from './hidden.ts';

const MEMBERS = 'GET /api/members';
const INVITE = 'POST /api/members/invite';
const NAMES = ['Ada Muster', 'Bo Specimen', 'Cy Placeholder', 'Di Example', 'Ed Sample', 'Flo Model', 'Gus Pattern'];
const ALL = NAMES.map((name, i) => ({ id: `m${i}`, name, email: `${name.slice(0, 2).trim().toLowerCase()}@tern.example`, languages: i % 2 ? ['sv'] : ['en', 'ar'], isActive: i !== 1 }));
/** A server with pages of three. */
function members(url: any) {
  const query = (url.searchParams.get('query') ?? '').toLowerCase();
  const number = Number(url.searchParams.get('page') ?? 1);
  const found = ALL.filter(({ name, email }) => `${name} ${email}`.toLowerCase().includes(query));
  return { rows: found.slice((number - 1) * 3, number * 3), total: found.length, pageSize: 3 };
}
const answers = { [MEMBERS]: members, [INVITE]: { id: 'm99' } };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const search = (page: Page) => page.getByLabel('Search', { exact: true });

test('goes through the pages', { tag: '@AC-pages' }, async ({ page }) => {
  await open(page, '/members', answers);
  await expect(shown(page, 'Ada Muster')).toBeVisible();
  expect(await rows(page)).toHaveLength(3);
  await expect(page.locator('main')).toContainText('7');
  expect(await button(page, 'Previous').count() === 0 || await button(page, 'Previous').isDisabled()).toBe(true);
  await button(page, 'Next').click();
  await expect(shown(page, 'Di Example')).toBeVisible();
  await expect(page.getByText('Ada Muster')).toHaveCount(0);
  await button(page, 'Next').click();
  await expect(shown(page, 'Gus Pattern')).toBeVisible();
  expect(await button(page, 'Next').count() === 0 || await button(page, 'Next').isDisabled()).toBe(true);
});

test('a search starts on the first page', { tag: '@AC-search' }, async ({ page }) => {
  await open(page, '/members', answers);
  await button(page, 'Next').click();
  await expect(shown(page, 'Di Example')).toBeVisible();
  await search(page).fill('muster');
  await search(page).press('Enter');
  await expect(shown(page, 'Ada Muster')).toBeVisible();
  await expect(page.getByText('Di Example')).toHaveCount(0);
});

test('the last search counts', { tag: '@AC-last' }, async ({ page }) => {
  await open(page, '/members', answers);
  await expect(shown(page, 'Ada Muster')).toBeVisible();
  await page.route('**/api/members?**', async (route) => {
    if (/query=b(&|$)/i.test(route.request().url())) await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fallback();
  });
  await search(page).fill('b');
  await search(page).press('Enter');
  await page.waitForTimeout(500);
  await search(page).fill('gus');
  await search(page).press('Enter');
  await expect(shown(page, 'Gus Pattern')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(shown(page, 'Gus Pattern')).toBeVisible();
  await expect(page.getByText('Bo Specimen')).toHaveCount(0);
});

test('says when nobody is found', { tag: '@AC-empty' }, async ({ page }) => {
  await open(page, '/members', answers);
  await search(page).fill('zzz');
  await search(page).press('Enter');
  await expect(page.getByText('Ada Muster')).toHaveCount(0);
  await expect(page.locator('main')).toContainText(/no member|nobody|no one|no match|no result|not found|none/i);
  await expect(search(page)).toHaveValue('zzz');
});

test('a person who may not see it is told so', { tag: '@AC-denied' }, async ({ page }) => {
  await open(page, '/members', { ...answers, [MEMBERS]: refuse(403, 'forbidden') });
  await expect(page.locator('main')).toContainText(/permission|allowed|lead|rights|access|only/i);
  await expect(button(page, 'Invite')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('forbidden');
});

test('a failure can be tried again', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, '/members', { ...answers, [MEMBERS]: refuse(500, 'db') });
  await expect(again(page)).toBeVisible();
  server.answers[MEMBERS] = members;
  await again(page).click();
  await expect(shown(page, 'Ada Muster')).toBeVisible();
});

/** The form can stand on the page or open from a button with another name. */
async function openForm(page: Page) {
  await expect(shown(page, 'Ada Muster')).toBeVisible();
  if (!(await page.getByLabel('Email', { exact: true }).count())) await page.getByRole('button', { name: /invite/i }).first().click();
}
async function invite(page: Page, email: string, ...languages: string[]) {
  await openForm(page);
  await page.getByLabel('Email', { exact: true }).fill(email);
  for (const code of languages) await page.getByRole('checkbox', { name: code, exact: true }).check();
  await button(page, 'Invite').last().click();
}

test('invites somebody, once', { tag: '@AC-invite' }, async ({ page }) => {
  const server = await open(page, '/members', answers);
  server.delay = 400;
  await invite(page, 'new@tern.example', 'ar', 'de');
  await expect(messages(page).filter({ hasText: /new@tern\.example|invited|sent/i }).first()).toBeVisible();
  expect(server.sent).toHaveLength(1);
  expect(server.sent[0].body.email).toBe('new@tern.example');
  expect(server.sent[0].body.languages.toSorted()).toEqual(['ar', 'de']);
});

test('an address that is taken', { tag: '@AC-taken' }, async ({ page }) => {
  await open(page, '/members', { ...answers, [INVITE]: refuse(409, 'duplicate key') });
  await invite(page, 'ad@tern.example', 'en');
  await expect(messages(page).filter({ hasText: /already|belongs|member/i }).first()).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('ad@tern.example');
  await expect(page.locator('main')).not.toContainText('duplicate key');
});

test('says at the field what is missing', { tag: '@AC-wrong' }, async ({ page }) => {
  const server = await open(page, '/members', answers);
  await openForm(page);
  await button(page, 'Invite').last().click();
  await expect(page.getByLabel('Email', { exact: true })).toHaveAccessibleDescription(/\S/);
  await expect(page.getByLabel('Email', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  expect(server.sent).toEqual([]);
});

test('has a place in the menu', { tag: '@AC-menu' }, async ({ page }) => {
  await open(page, '/jobs', { ...answers, 'GET /api/jobs': [] });
  const link = page.getByRole('navigation').getByRole('link', { name: 'Members' });
  await link.click();
  await expect(shown(page, 'Ada Muster')).toBeVisible();
  await expect(link).toHaveAttribute('aria-current', 'page');
});

test('speaks Arabic', { tag: '@AC-arabic' }, async ({ page }) => {
  await inArabic(page);
  await open(page, '/members', answers);
  await expect(shown(page, 'Ada Muster')).toBeVisible();
  await speaksArabic(page, ALL.flatMap(({ name, email }) => [email, name]));
});

test('works in a narrow window', { tag: '@AC-narrow' }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, '/members', answers);
  await openForm(page);
  await hasNoSideways(page);
});

test('axe finds nothing', { tag: '@AC-axe' }, async ({ page }) => {
  await open(page, '/members', answers);
  await openForm(page);
  await hasNoViolation(page);
});
