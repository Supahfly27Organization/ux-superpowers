import type { Page } from '@playwright/test';
import { states } from './states.ts';
import { expect, linuxFont, noViolations, test, tooWide, wideFont } from './support.ts';

/** Texts that are cut off, and whether the page scrolls sideways. */
const cutOff = async (page: Page) => {
  const cut = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main *')]
      .filter((one) => !one.closest('.visually-hidden') && getComputedStyle(one).display !== 'inline' && one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0)
      .map((one) => `${one.className}: ${one.textContent}`),
  );
  return [...((await tooWide(page)) > 0 ? ['the page'] : []), ...cut];
};

for (const [name, reach] of Object.entries(states)) {
  test(`${name}: axe-core finds nothing, and no text is cut off`, async ({ page, server, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await reach(page, server, context);
    await noViolations(page);
    expect(await cutOff(page)).toEqual([]);
    for (const control of await page.getByRole('button').all()) {
      const box = await control.boundingBox();
      expect(Math.min(box!.width, box!.height), await control.innerText()).toBeGreaterThanOrEqual(44);
    }
    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    expect(await cutOff(page), 'with text twice as large').toEqual([]);
    await page.setViewportSize({ width: 320, height: 568 });
    expect(await cutOff(page), 'with text twice as large at 320 pixels').toEqual([]);
    const wide = await page.addStyleTag({ content: wideFont });
    expect(await cutOff(page), 'with text twice as large at 320 pixels, in wide typefaces').toEqual([]);
    await wide.evaluate((tag) => (tag as Element).remove());
    await page.addStyleTag({
      content: 'html { font-size: 100% } * { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important }',
    });
    expect(await cutOff(page), 'with wide text spacing at 320 pixels').toEqual([]);
    for (const size of [{ width: 768, height: 1024 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(size);
      expect(await cutOff(page), `with wide text spacing at ${size.width} pixels`).toEqual([]);
      const linux = await page.addStyleTag({ content: linuxFont });
      expect(await cutOff(page), `with wide text spacing at ${size.width} pixels, in the typefaces of Linux`).toEqual([]);
      await linux.evaluate((tag) => (tag as Element).remove());
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addStyleTag({ content: wideFont });
    expect(await cutOff(page), 'also in a wide typeface').toEqual([]);
  });
}
