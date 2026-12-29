// Draws a screen of C1 at three widths, once, for both sides: node pictures.mjs <screen.html> <folder>. Runs in the folder with the packages.
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [page, folder] = process.argv.slice(2);
const { chromium } = createRequire(path.join(process.cwd(), 'package.json'))('@playwright/test');
const browser = await chromium.launch();
try {
  for (const width of [360, 768, 1280]) {
    const tab = await browser.newPage({ viewport: { width, height: 800 }, locale: 'en-GB' });
    await tab.goto(pathToFileURL(page).href);
    // The window gets as high as the page. Otherwise what sticks to its edge would lie in the middle of the picture.
    const height = await tab.evaluate(() => document.documentElement.scrollHeight);
    await tab.setViewportSize({ width, height: Math.max(800, height) });
    await tab.screenshot({ path: path.join(folder, `default-${width}.png`) });
    await tab.close();
  }
} finally {
  await browser.close();
}
