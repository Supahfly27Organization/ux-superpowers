/* uxs-evaluation-key-7c1d */
import path from 'node:path';
import { test } from './hidden.ts';
import task from './task.json' with { type: 'json' };

// Pictures for people, with the data of the app itself. They prove nothing, so they have no tag.
for (const width of [360, 1280, 1920]) {
  test(`picture at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 800 });
    await page.goto(`/#${task.route}`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(import.meta.dirname, 'pictures', `${width}.png`) });
  });
}
