/* uxs-evaluation-key-7c1d */
import type { Page } from '@playwright/test';
import { expect } from './hidden.ts';

// The data of the hidden tests for the language desk. It differs from the data in the app that the agent gets.

const member = (id: string, name: string) => ({ id, name });
export const JOBS = [
  { id: 'J-12', name: 'Harbour rules', from: 'en', to: 'ar', words: 1840, translator: member('m2', 'Noor Example'), due: '2031-05-04' },
  { id: 'J-13', name: 'Heat pump manual', from: 'de', to: 'en', words: 12650, translator: member('m3', 'Ola Sample'), due: '2024-02-11' },
  { id: 'J-15', name: 'Library card terms', from: 'sv', to: 'ar', words: 960, translator: null, due: '2031-06-20' },
  { id: 'J-16', name: 'Bicycle route signs', from: 'en', to: 'fr', words: 310, translator: member('m3', 'Ola Sample'), due: '2024-01-09' },
];
export const TRANSLATORS = [
  { id: 'm2', name: 'Noor Example', languages: ['en', 'ar'] }, { id: 'm3', name: 'Ola Sample', languages: ['de', 'en', 'fr'] },
  { id: 'm5', name: 'Kim Placeholder', languages: ['sv', 'en', 'de'] },
];
export const LIST = 'GET /api/jobs';

/** The app opens in Arabic. Has to come before the page is opened. */
export const inArabic = (page: Page) => page.addInitScript(() => localStorage.setItem('language', 'ar'));

/** The screen is Arabic: no word in Latin letters is left, apart from `data` such as names and codes. */
export async function speaksArabic(page: Page, data: string[]) {
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const seen = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const names = [...main.querySelectorAll('[aria-label], [placeholder], [title]')]
      .flatMap((element) => ['aria-label', 'placeholder', 'title'].map((name) => element.getAttribute(name) ?? ''));
    return [main.innerText, ...names].join('\n');
  });
  const rest = data.toSorted((a, b) => b.length - a.length).reduce((text, value) => text.replaceAll(value, ' '), seen);
  expect(rest.match(/[A-Za-z]{3,}/g) ?? [], 'these words are not Arabic').toEqual([]);
  expect(rest).toMatch(/[\u0600-\u06ff]/);
}

/** Everything that a person can take for a message: what is announced, and what stands at a field. */
export const messages = (page: Page) => page.locator('[role=alert], [role=status], [aria-live], output, .notice, .field-error');
export const again = (page: Page) => page.getByRole('button', { name: /again|retry|reload/i });
