import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';

// These tests use "npm run dev" and its stand-in for the server. No request is answered here.
const address = (name: string) => `http://localhost:5179/${name && `?case=${name}`}`;
const book = async (page: Page, name = 'Birch') => page.getByRole('button', { name: `Book ${name}`, exact: true }).click();
const says = async (page: Page, text: string) => expect(page.getByRole('main').getByText(text).first()).toBeVisible({ timeout: 40_000 });

const cases: [name: string, act: (page: Page) => Promise<void>, text: string][] = [
  ['', book, 'Yours until'],
  ['taken', book, 'Birch was already taken'],
  ['taken-all', async (page) => {
    await page.getByText('60 minutes').click();
    await book(page, 'Maple');
  }, '2 rooms are free for 30.'],
  ['none', async () => {}, 'No room is free for 30 minutes'],
  ['none-60', async (page) => page.getByText('60 minutes').click(), 'No room is free for 60 minutes'],
  ['slow', async () => {}, 'Looking for free rooms'],
  ['no-answer', book, 'Birch was not booked'],
  ['no-answer-taken', book, 'Birch was no longer free for 30 minutes.'],
  ['no-answer-twice', async (page) => {
    await book(page);
    await page.getByRole('button', { name: 'Try Birch again' }).click({ timeout: 20_000 });
  }, 'Birch was already taken, perhaps by you'],
  ['quick-failure', book, 'Birch was no longer free for 30 minutes.'],
  ['cancelled', async (page) => {
    await book(page);
    await says(page, 'Yours until');
    await page.waitForTimeout(5_500);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  }, 'Birch is no longer booked for you.'],
  ['reload', async (page) => {
    await book(page);
    await expect(page.getByRole('button', { name: 'Booking Birch' })).toBeVisible();
    await page.waitForTimeout(1_000);
    await page.reload();
  }, 'Birch was no longer free for 30 minutes.'],
  ['no-answer-signed-out', book, 'so we could not look it up.'],
  ['second-room', async (page) => {
    await book(page);
    await page.getByRole('button', { name: 'Back to the free rooms' }).click();
    await book(page, 'Maple');
    await says(page, 'We do not know if Maple is yours');
    await page.getByRole('button', { name: 'Show Birch' }).click();
  }, 'Back to Maple'],
  ['booked-not-loaded', async (page) => {
    await book(page);
    await page.getByRole('button', { name: 'Back to the free rooms' }).click();
    await says(page, 'You booked Birch until');
  }, 'The free rooms could not be loaded'],
  ['long-names', async (page) => book(page, 'Llanfairpwllgwyngyllgogerychwyrndrobwll'), 'Yours until'],
  ['no-connection', async (page) => {
    await book(page);
    await says(page, 'We do not know if Birch is yours');
  }, 'Birch was not booked'],
  ['refused', book, 'The server refused the booking.'],
  ['signed-out', async (page) => {
    await book(page);
    await says(page, 'The server does not let you in, so we could not look it up.');
    await page.getByRole('button', { name: 'Load the page again' }).click();
  }, 'Birch was no longer free for 30 minutes.'],
  ['signed-out-at-once', async (page) => {
    await says(page, 'The server does not let you in');
    await page.getByRole('button', { name: 'Load the page again' }).click();
  }, 'free until'],
  ['not-loaded', async () => {}, 'The free rooms could not be loaded'],
  ['partial', async (page) => {
    await says(page, 'floor not known');
    await book(page);
  }, 'Yours for'],
  ['short-booking', book, 'Your booking of Birch has ended.'],
];

test.describe('the stand-in', () => {
  for (const [name, act, text] of cases) {
    test(`shows at ${name ? `?case=${name}` : 'the plain address'}: ${text}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto(address(name));
      await act(page);
      await says(page, text);
    });
  }
});

test('nothing of the stand-in is in the build', () => {
  const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  expect(files.length).toBeGreaterThan(1);
  for (const { parentPath, name } of files) {
    const text = readFileSync(join(parentPath, name), 'utf8');
    for (const trace of ['stand-in', 'STAND-IN', 'Referer', 'Weeping Willow', 'Llanfair', '?case']) expect(text, `${name} holds "${trace}"`).not.toContain(trace);
  }
});
