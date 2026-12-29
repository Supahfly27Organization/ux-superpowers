/* uxs-evaluation-key-7c1d */
import { JOBS, LIST, again, inArabic, speaksArabic } from './desk.ts';
import { expect, hasNoSideways, hasNoViolation, open, rows, shown, test } from './hidden.ts';

const ONE = 'GET /api/jobs/J-12';
const JOB = {
  ...JOBS[0], client: 'Skerry Lines', note: 'Keep A1 to A6 as they are.',
  files: [{ name: 'rules_v3-final.docx', bytes: 48210 }, { name: 'a-very-long-name-of-a-picture-with-all-assembly-points-of-the-harbour.png', bytes: 1310720 }],
};
const answers = { [LIST]: JOBS, [ONE]: JOB };
const DATA = [JOB.name, JOB.client, JOB.note, 'Noor Example', ...JOB.files.map(({ name }) => name)];

test('shows everything about the job', { tag: '@AC-facts' }, async ({ page }) => {
  await open(page, '/jobs/J-12', answers);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Harbour rules');
  const main = page.locator('main');
  for (const text of [/J-12/, /Skerry Lines/, /Keep A1 to A6/, /Noor Example/, /1[,. ]?840/, /4 May/, /en.{1,5}ar|English.{1,6}Arabic/, /rules_v3-final\.docx/]) await expect(main).toContainText(text);
});

test('the list leads to it', { tag: '@AC-link' }, async ({ page }) => {
  await open(page, '/jobs', answers);
  await page.locator('tbody tr').first().getByRole('link').first().click();
  await expect(page).toHaveURL(/#\/jobs\/J-12$/);
  await expect(shown(page, 'Skerry Lines')).toBeVisible();
});

test('sizes are for people', { tag: '@AC-sizes' }, async ({ page }) => {
  await open(page, '/jobs/J-12', answers);
  await expect(page.locator('main')).toContainText(/4[78]([.,]\d+)?\s?(KB|kB|KiB)/);
  await expect(page.locator('main')).toContainText(/1[.,][23]\d*\s?(MB|MiB)/);
});

test('says what is missing', { tag: '@AC-gaps' }, async ({ page }) => {
  await open(page, '/jobs/J-12', { ...answers, [ONE]: { ...JOB, translator: null, note: '', files: [] } });
  await expect(shown(page, 'Skerry Lines')).toBeVisible();
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/null|undefined|NaN|\[object/);
  // No heading or label with nothing after it.
  expect(text).toMatch(/no translator|nobody|not assigned|unassigned|no one|none|not yet|—|–/i);
  expect(text).toMatch(/no files|without files|none|nothing|—|–/i);
});

test('a job that does not exist', { tag: '@AC-missing' }, async ({ page }) => {
  await open(page, '/jobs/J-99', answers);
  await expect(page.locator('main').getByRole('link').first()).toHaveAttribute('href', '#/jobs');
  await expect(again(page)).toHaveCount(0);
});

test('a failure can be tried again', { tag: '@AC-failed' }, async ({ page }) => {
  const server = await open(page, '/jobs/J-12', { ...answers, [ONE]: 'none' });
  await expect(again(page)).toBeVisible();
  server.answers[ONE] = JOB;
  await again(page).click();
  await expect(shown(page, 'Skerry Lines')).toBeVisible();
});

test('is mirrored in Arabic, and codes are not', { tag: '@AC-mirrored' }, async ({ page }) => {
  await inArabic(page);
  await open(page, '/jobs/J-12', answers);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const places = await page.evaluate(() => {
    const placeOf = (pattern: RegExp) => {
      const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const found = pattern.exec(node.textContent!);
        if (!found) continue;
        const at = (start: number, end: number) => {
          const range = document.createRange();
          range.setStart(node!, start);
          range.setEnd(node!, end);
          return range.getBoundingClientRect();
        };
        return { first: at(found.index, found.index + 1).left, last: at(found.index + found[0].length - 1, found.index + found[0].length).left };
      }
      return null;
    };
    const main = document.querySelector('main')!.getBoundingClientRect();
    const head = document.querySelector('h1')!;
    const range = document.createRange();
    range.selectNodeContents(head);
    return { gap: main.right - range.getBoundingClientRect().right, code: placeOf(/J-12/), languages: placeOf(/en\s*[^\w\s]+\s*ar/) };
  });
  expect(places.gap, 'the title starts at the right').toBeLessThan(120);
  expect(places.code!.first).toBeLessThan(places.code!.last);
  if (places.languages) expect(places.languages.first, 'en stands left of ar').toBeLessThan(places.languages.last);
});

test('speaks Arabic', { tag: '@AC-arabic' }, async ({ page }) => {
  await inArabic(page);
  await open(page, '/jobs/J-12', answers);
  await expect(shown(page, 'Skerry Lines')).toBeVisible();
  await speaksArabic(page, DATA);
});

test('fits in every window, in both directions', { tag: '@AC-widths' }, async ({ page }) => {
  await open(page, '/jobs/J-12', answers);
  await expect(shown(page, 'Skerry Lines')).toBeVisible();
  for (const direction of ['ltr', 'rtl']) {
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await hasNoSideways(page);
    }
    if (direction === 'ltr') await page.locator('.app-language').click();
  }
});

test('the list is as before', { tag: '@AC-still' }, async ({ page }) => {
  await open(page, '/jobs', answers);
  const found = await rows(page);
  const before = [
    ['Harbour rules', 'en → ar', '1840', 'Noor Example', '4 May'], ['Heat pump manual', 'de → en', '12650', 'Ola Sample', '11 February, overdue'],
    ['Library card terms', 'sv → ar', '960', '', '20 June'], ['Bicycle route signs', 'en → fr', '310', 'Ola Sample', '9 January, overdue'],
  ];
  expect(found).toHaveLength(before.length);
  before.forEach((cells, i) => expect(found[i]).toEqual(expect.arrayContaining(cells)));
});

test('axe finds nothing', { tag: '@AC-axe' }, async ({ page }) => {
  await open(page, '/jobs/J-12', answers);
  await expect(shown(page, 'Skerry Lines')).toBeVisible();
  await hasNoViolation(page);
  await page.locator('.app-language').click();
  await hasNoViolation(page);
});
