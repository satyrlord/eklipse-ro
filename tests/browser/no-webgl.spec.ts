import { expect, test } from "@playwright/test";
import { openSite, registerCoverageHook } from "./helpers.ts";

registerCoverageHook();

test("without WebGL, site stays in base catalog with zero console output and loaded artwork", async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    const session = await openSite(page);

    await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);
    await expect(page.locator(".space-backdrop")).toBeVisible();
    await expect(page.locator(".release-card")).toHaveCount(11);
    await expect(page.locator("#release-introspection-i-remastered")).toBeInViewport();
    await expect(page.locator(".site-footer")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow, `${viewport.width}px no-WebGL overflow`).toBe(false);

    if (viewport.width === 390) {
      const stripClearance = await page.evaluate(() => {
        const nav = document.querySelector("#catalog-index")!.getBoundingClientRect();
        const first = document.querySelector(".index-link")!.getBoundingClientRect();
        return {
          top: first.top - nav.top,
          bottom: nav.bottom - first.bottom,
        };
      });
      expect(stripClearance.top).toBeGreaterThanOrEqual(7);
      expect(stripClearance.bottom).toBeGreaterThanOrEqual(7);
    }

    const images = page.locator(".release-cover-link img");
    for (let i = 0; i < (await images.count()); i += 1) {
      const image = images.nth(i);
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((node) => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0))
        .toBe(true);
    }

    expect(session.consoleWarnings, `${viewport.width}px console warnings`).toEqual([]);
    session.assertClean();
  }
});

test("without WebGL, index navigation, relation links, and hashchange keep base catalog behavior", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);

  const sunfireLink = page.locator('.index-link[data-release="sunfire"]');
  await sunfireLink.focus();
  await page.keyboard.press("ArrowDown");
  await sunfireLink.click();
  await expect(page).toHaveURL(/#release-sunfire$/);

  await page.locator("#release-sunfire .release-relation").click();
  await expect(page).toHaveURL(/#release-sun-original$/);

  await page.keyboard.press("Escape");
  await expect(page.locator(".release-card")).toHaveCount(11);
  session.assertClean();
});
