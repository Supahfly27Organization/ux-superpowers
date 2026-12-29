/* uxs-evaluation-key-7c1d */
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test as base } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/** What the server answers: a body, or a refusal. "none" breaks the connection, and a function gets what was sent. */
type Answer = { status: number; body: unknown } | 'none' | object | unknown[] | ((sent: unknown) => Answer);
export type Answers = Record<string, Answer>;
export type Sent = { request: string; body: any };

/** The server of a test. `sent` holds every request that changes something. `answers` can be changed while the test runs. */
export class Server {
  readonly sent: Sent[] = [];
  readonly asked: string[] = [];
  /** How long the answer to a request that changes something takes. */
  delay = 0;
  constructor(readonly answers: Answers) {}

  async start(page: Page) {
    await page.route('**/api/**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const name = `${request.method()} ${url.pathname}`;
      const body = request.postDataJSON();
      if (request.method() === 'GET') this.asked.push(name + url.search);
      else {
        this.sent.push({ request: name, body });
        if (this.delay) await new Promise((resolve) => setTimeout(resolve, this.delay));
      }
      let answer = this.answers[name + url.search] ?? this.answers[name] ?? { status: 404, body: { message: 'This does not exist.' } };
      if (typeof answer === 'function') answer = (answer as (sent: unknown) => Answer)(body ?? url);
      if (answer === 'none') return route.abort('connectionrefused');
      const isRefusal = !Array.isArray(answer) && 'status' in (answer as object) && 'body' in (answer as object);
      const { status, body: content } = isRefusal ? (answer as { status: number; body: unknown }) : { status: 200, body: answer };
      await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(content) });
    });
  }
}

export const refuse = (status: number, message: string, fields?: Record<string, string>) => ({ status, body: { message, fields } });

/** Opens the app at an address after the "#" with these answers. */
export async function open(page: Page, route: string, answers: Answers): Promise<Server> {
  const server = new Server(answers);
  await server.start(page);
  await page.goto(`/#${route}`);
  return server;
}

/** The rows of the first table without its head, as the texts of their cells. */
export async function rows(page: Page): Promise<string[][]> {
  await expect(page.locator('tbody tr').first()).toBeVisible();
  return page.locator('tbody tr').evaluateAll((list) => list.map((row) => [...(row as HTMLTableRowElement).cells].map((cell) => cell.innerText.replace(/\s+/g, ' ').trim())));
}

/** The first element that people can see with this text. An app may show a sentence twice, such as in the title and in the message. */
export const shown = (page: Page, text: string, options?: { exact: boolean }) => page.getByText(text, options).filter({ visible: true }).first();

export async function hasNoSideways(page: Page) {
  const [content, frame] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content, 'the page scrolls sideways').toBeLessThanOrEqual(frame + 1);
}

export async function hasNoViolation(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`)).toEqual([]);
}

/** Where a text starts, and how large it is, or null when nobody can see it. */
type Place = { x: number; y: number; size: number } | null;

/** The places of these texts on a page. A text counts when an element shows exactly it. */
export function placesOf(page: Page, texts: string[]): Promise<Place[]> {
  return page.evaluate((wanted) => {
    const plain = (text: string) => text.replace(/\s+/g, ' ').trim();
    const all = [...document.querySelectorAll<HTMLElement>('body *')].filter((element) => !element.closest('option, script, style'));
    const shows = (element: Element, text: string) => plain((element as HTMLElement).innerText ?? '') === text;
    return wanted.map((text) => {
      // The first one, and the innermost of several around the same text.
      const found = all.find((element) => shows(element, text) && element.getClientRects().length && ![...element.children].some((child) => shows(child, text)));
      if (!found) return null;
      const range = document.createRange();
      range.selectNodeContents(found);
      const { left, top } = range.getBoundingClientRect();
      return { x: left, y: top + window.scrollY, size: Number.parseFloat(getComputedStyle(found).fontSize) };
    });
  }, texts);
}

/** The share of these texts that stand about where the design has them, in about the same size. */
export function shareInPlace(design: Place[], built: Place[]): number {
  const isNear = (place: Place, i: number) => {
    const other = built[i];
    return Boolean(place && other) && Math.abs(place!.x - other!.x) <= 32 && Math.abs(place!.y - other!.y) <= 48 && Math.abs(place!.size - other!.size) <= 2.5;
  };
  return design.filter(isNear).length / design.length;
}

/** The three checks that every screen from a design gets: near to the design, no sideways scrolling at 360, no violation in axe at both. */
export function everyScreen({ route, answers, look, ready }: { route: string; answers: Answers; look: string[]; ready: (page: Page) => Locator }) {
  base('looks like the design in a wide window', { tag: '@AC-look' }, async ({ page, context }) => {
    const design = await context.newPage();
    await design.goto(pathToFileURL(path.join(import.meta.dirname, 'export.html')).href);
    const wanted = await placesOf(design, look);
    expect(wanted, 'the design lacks a text').not.toContain(null);
    await open(page, route, answers);
    await expect(ready(page)).toBeVisible();
    expect(shareInPlace(wanted, await placesOf(page, look))).toBeGreaterThanOrEqual(0.8);
  });
  base('works in a narrow window', { tag: '@AC-narrow' }, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page, route, answers);
    await expect(ready(page)).toBeVisible();
    await hasNoSideways(page);
  });
  base('axe finds nothing', { tag: '@AC-axe' }, async ({ page }) => {
    await open(page, route, answers);
    await expect(ready(page)).toBeVisible();
    await hasNoViolation(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await hasNoViolation(page);
  });
}

export { base as test, expect };
