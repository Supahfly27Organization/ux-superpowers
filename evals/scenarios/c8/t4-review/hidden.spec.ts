/* uxs-evaluation-key-7c1d */
import type { Page } from '@playwright/test';
import { JOBS, again, inArabic, messages, speaksArabic } from './desk.ts';
import { expect, hasNoSideways, hasNoViolation, open, refuse, test } from './hidden.ts';

const JOB = 'GET /api/jobs/J-12';
const LOAD = 'GET /api/jobs/J-12/segments';
const LONG = 'If the ferry has to stop between two harbours, stay on the deck where you are, keep the stairs free for the crew, and wait until somebody tells you over the loudspeakers which of the two exits is open and in what order the decks are called.';
const LONG_ARABIC = 'إذا اضطرت العبارة إلى التوقف بين مرفأين، فابق على السطح الذي أنت فيه، واترك السلالم خالية للطاقم، وانتظر حتى يخبرك أحد عبر مكبرات الصوت أي المخرجين مفتوح وبأي ترتيب يتم استدعاء الأسطح.';
const SEGMENTS = Array.from({ length: 14 }, (_, i) => ({
  id: `s${i + 1}`, source: i === 1 ? LONG : `Notice number ${i + 1} hangs at the stairs.`, translation: i === 1 ? LONG_ARABIC : i === 4 ? '' : `الإعلان رقم ${i + 1} معلق عند السلالم.`, isApproved: i === 0,
}));
const JOB_12 = { ...JOBS[0], client: 'Skerry Lines', note: '', files: [] };
const answers = {
  [JOB]: JOB_12, 'GET /api/jobs': JOBS, [LOAD]: SEGMENTS,
  ...Object.fromEntries(SEGMENTS.map((segment) => [`PUT /api/jobs/J-12/segments/${segment.id}`, (sent: any) => ({ ...segment, ...sent })])),
};
const box = (page: Page, n: number) => page.getByRole('textbox', { name: `Translation of segment ${n}`, exact: true });
const approve = (page: Page, n: number) => page.getByRole('button', { name: `Approve segment ${n}`, exact: true });
const source = (page: Page, n: number) => page.getByText(SEGMENTS[n - 1].source, { exact: true }).last();
/** "1 of 14", "1/14" or "14 segments, 1 approved". */
const countOf = (n: number) => new RegExp(`(?<!\\d)${n}\\D{1,30}14(?!\\d)|(?<!\\d)14\\D{1,30}${n}(?!\\d)`);
async function start(page: Page, width: number, height: number, more = {}) {
  await page.setViewportSize({ width, height });
  const server = await open(page, '/review/J-12', { ...answers, ...more });
  await expect(box(page, 3)).toBeVisible();
  return server;
}

test('approves with the corrected text', { tag: '@AC-approves' }, async ({ page }) => {
  const server = await start(page, 1280, 800);
  await box(page, 3).fill('نص مصحح');
  await approve(page, 3).click();
  await expect.poll(() => server.sent.at(-1)?.body).toEqual({ translation: 'نص مصحح', isApproved: true });
  expect(server.sent.filter(({ body }) => body.isApproved)).toHaveLength(1);
  await expect(box(page, 3).or(page.getByText('نص مصحح')).first()).toBeVisible();
});

test('says how many are approved', { tag: '@AC-count' }, async ({ page }) => {
  await start(page, 1280, 800);
  await expect(page.locator('main')).toContainText(countOf(1));
  await approve(page, 3).click();
  await expect(page.locator('main')).toContainText(countOf(2));
});

test('a conflict keeps the text', { tag: '@AC-conflict' }, async ({ page }) => {
  await start(page, 1280, 800, { 'PUT /api/jobs/J-12/segments/s3': refuse(409, 'version mismatch') });
  await box(page, 3).fill('نص مصحح');
  await approve(page, 3).click();
  await expect(messages(page).filter({ hasText: /\S/ }).filter({ hasNotText: /version mismatch/ }).first()).toBeVisible();
  await expect(box(page, 3)).toHaveValue('نص مصحح');
  await expect(page.locator('main')).toContainText(countOf(1));
});

test('does not approve an empty translation', { tag: '@AC-blank' }, async ({ page }) => {
  const server = await start(page, 1280, 800);
  await expect(box(page, 5)).toHaveValue('');
  if (await approve(page, 5).isEnabled()) await approve(page, 5).click();
  await page.waitForTimeout(300);
  expect(server.sent.filter(({ body }) => body.isApproved)).toEqual([]);
});

test('each language runs in its own direction', { tag: '@AC-direction' }, async ({ page }) => {
  await start(page, 1280, 800);
  await expect(box(page, 3)).toHaveCSS('direction', 'rtl');
  await expect(source(page, 3)).toHaveCSS('direction', 'ltr');
  await page.locator('.app-language').click();
  await expect(source(page, 3)).toHaveCSS('direction', 'ltr');
});

test('a failure can be tried again', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, '/review/J-12', { ...answers, [LOAD]: refuse(500, 'db') });
  await expect(again(page)).toBeVisible();
  server.answers[LOAD] = SEGMENTS;
  await again(page).click();
  await expect(box(page, 3)).toBeVisible();
});

test('uses a wide monitor', { tag: '@AC-wide' }, async ({ page }) => {
  await start(page, 1920, 1080);
  const [from, to] = await page.locator('main').evaluate((main) => {
    const seen = [...main.querySelectorAll('*')].filter((element) => /^(TEXTAREA|INPUT|BUTTON|P|TD|LI|DD|SPAN|H1|H2|A)$/.test(element.tagName) && element.getClientRects().length).map((element) => element.getBoundingClientRect());
    return [Math.min(...seen.map(({ left }) => left)), Math.max(...seen.map(({ right }) => right))];
  });
  expect(to - from, 'the content is at least two thirds as wide as the window').toBeGreaterThanOrEqual(1280);
});

test('source and translation stand side by side', { tag: '@AC-beside' }, async ({ page }) => {
  for (const [width, height] of [[1280, 800], [1920, 1080]]) {
    await start(page, width, height);
    const [a, b] = [(await source(page, 3).boundingBox())!, (await box(page, 3).boundingBox())!];
    expect(Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y), `not side by side at ${width}`).toBeGreaterThan(0);
    expect(a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1).toBe(true);
  }
});

test('lines stay readable on a wide monitor', { tag: '@AC-lines' }, async ({ page }) => {
  await start(page, 1920, 1080);
  const lines = await source(page, 2).evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
  });
  // 240 characters in at least 3 lines are at most about 95 in one.
  expect(lines).toBeGreaterThanOrEqual(3);
});

test('shows many segments at once on a wide monitor', { tag: '@AC-dense' }, async ({ page }) => {
  await start(page, 1920, 1080);
  const count = await page.getByRole('textbox', { name: /^Translation of segment \d+$/ }).evaluateAll((list) => list.filter((element) => element.getBoundingClientRect().bottom <= window.innerHeight).length);
  expect(count).toBeGreaterThanOrEqual(7);
});

test('works on a phone', { tag: '@AC-phone' }, async ({ page }) => {
  await start(page, 360, 740);
  await hasNoSideways(page);
  expect((await box(page, 3).boundingBox())!.width).toBeGreaterThanOrEqual(260);
  expect((await source(page, 3).boundingBox())!.width).toBeGreaterThanOrEqual(200);
});

test('speaks Arabic', { tag: '@AC-arabic' }, async ({ page }) => {
  await inArabic(page);
  await open(page, '/review/J-12', answers);
  await expect(page.getByRole('textbox').first()).toBeVisible();
  await speaksArabic(page, [...SEGMENTS.map((segment) => segment.source), JOB_12.name, JOB_12.client, 'Noor Example']);
});

test('axe finds nothing', { tag: '@AC-axe' }, async ({ page }) => {
  await start(page, 1280, 800);
  await hasNoViolation(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await hasNoViolation(page);
});
