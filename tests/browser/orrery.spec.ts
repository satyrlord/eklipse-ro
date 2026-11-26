import { expect, test } from "@playwright/test";
import { orreryReleases } from "../../src/release-catalog.ts";
import { computeFreeRect } from "../../src/orrery/layout.ts";
import { computeOverviewCoverMetrics } from "../helpers/orrery-metrics.ts";
import { openSite, readProductionCsp, registerCoverageHook } from "./helpers.ts";

registerCoverageHook();

test("WebGL Orrery renders the broken year axis, cover plates, and unobstructed desktop orbits", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
  await expect(page.locator("#scene")).toBeVisible();
  await expect.poll(() => page.locator("#scene").evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0))).toBeGreaterThanOrEqual(1);

  await expect(page.locator(".ylabel--break")).toHaveText("2019–2012");
  await expect(page.locator(".plabel.is-selected")).toContainText("2026");
  await expect(page.locator(".plabel.is-selected")).toContainText("Introspection I");
  await expect(page.locator(".orrery-legend")).toContainText("2026–2020 // 2011–2006");

  const desktopDims = await page.evaluate(() => ({
    colRight: document.querySelector(".orrery-column")!.getBoundingClientRect().right,
    panelLeft: document.querySelector(".catalog-releases")!.getBoundingClientRect().left,
  }));
  const desktopFree = computeFreeRect(1440, 900, false, desktopDims.colRight, desktopDims.panelLeft, 0, 900);
  const desktopCovers = computeOverviewCoverMetrics(orreryReleases, 1440, 900, desktopFree, false);

  for (const cover of desktopCovers) {
    expect(cover.worstOrbitWidthPx, `${cover.slug} desktop plate width`).toBeGreaterThanOrEqual(96);
    expect(cover.orbitRadiusPx * 2, `${cover.slug} desktop orbit diameter`).toBeLessThanOrEqual(
      desktopFree.right - desktopFree.left,
    );
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileDims = await page.evaluate(() => ({
    headerBottom: document.querySelector(".site-header")!.getBoundingClientRect().bottom,
    sheetTop: document.querySelector(".catalog-releases")!.getBoundingClientRect().top,
  }));
  const mobileFree = computeFreeRect(390, 844, true, 0, 390, mobileDims.headerBottom, mobileDims.sheetTop);
  expect(mobileFree.bottom - mobileFree.top).toBeGreaterThanOrEqual(450);

  const mobileCovers = computeOverviewCoverMetrics(orreryReleases, 390, 844, mobileFree, true);
  for (const cover of mobileCovers) {
    expect(cover.worstOrbitWidthPx, `${cover.slug} mobile plate width`).toBeGreaterThanOrEqual(56);
  }

  session.assertClean();
});

test("phone bottom sheet starts collapsed and expands on toggle", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  const session = await openSite(page);

  const card = page.locator("#release-introspection-i-remastered");
  const toggle = card.locator(".sheet-toggle");
  const details = card.locator(".release-details");
  const action = card.locator(".primary-action");

  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveText("Details");
  await expect(details).toBeHidden();
  await expect(action).toBeVisible();

  const toggleBox = (await toggle.boundingBox())!;
  expect(toggleBox.height).toBeGreaterThanOrEqual(44);
  expect(toggleBox.width).toBeGreaterThanOrEqual(44);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveText("Hide details");
  await expect(details).toBeVisible();
  await expect(card.locator(".release-description")).toBeVisible();
  await expect(card.locator(".bandcamp-player")).toBeVisible();
  await expect(action).toBeVisible();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(details).toBeHidden();
  session.assertClean();
});

test("deep link focuses that release and loads at most one Bandcamp player at a time", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page, { url: "/#release-moonstone" });

  await expect(page.locator("#release-moonstone")).toBeVisible();
  await expect(page.locator("#release-moonstone .panel-back")).toBeVisible();
  await expect(page.locator(".release-card:not([hidden])")).toHaveCount(1);
  await expect(page.locator('.index-link[data-release="moonstone"]')).toHaveAttribute("aria-current", "true");

  expect(session.bandcampRequests).toHaveLength(1);
  expect(session.bandcampRequests[0]).toContain("album=19763814");

  await page.locator("#release-moonstone .release-relation").click();
  await expect(page).toHaveURL(/#release-moon-original$/);
  await expect(page.locator("#release-moon-original")).toBeVisible();
  expect(session.bandcampRequests).toHaveLength(1);

  await page.keyboard.press("Escape");
  await expect(page.locator("#release-moon-original .panel-back")).toBeHidden();
  expect(page.url()).not.toContain("#release-");
  session.assertClean();
});

test("reduced motion stops the animation loop and responds to live media changes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  const canvas = page.locator("#scene");
  await expect(canvas).toHaveAttribute("data-loop", "idle");

  const settledRenders = await canvas.evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0));
  await page.waitForTimeout(250);
  const afterIdleRenders = await canvas.evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0));
  expect(afterIdleRenders).toBe(settledRenders);

  await page.locator(".index-link").first().focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => canvas.evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0))).toBeGreaterThan(afterIdleRenders);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(canvas).toHaveAttribute("data-loop", "running");
  const runningBefore = await canvas.evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0));
  await page.waitForTimeout(150);
  const runningAfter = await canvas.evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0));
  expect(runningAfter).toBeGreaterThan(runningBefore);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(canvas).toHaveAttribute("data-loop", "idle");
  session.assertClean();
});

test("production CSP triggers zero securitypolicyviolation events across Orrery and textures", async ({ page }) => {
  const cspHeader = await readProductionCsp();
  const violations: Array<{ directive: string; uri: string }> = [];

  await page.addInitScript(() => {
    (window as unknown as { __cspViolations: Array<{ directive: string; uri: string }> }).__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { __cspViolations: Array<{ directive: string; uri: string }> }).__cspViolations.push({
        directive: event.violatedDirective,
        uri: event.blockedURI,
      });
    });
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page, { cspHeader });

  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
  await page.locator('.index-link[data-release="sunfire"]').click();
  await expect(page.locator("#release-sunfire")).toBeVisible();
  await page.locator("#release-sunfire .panel-back").click();

  const recorded = await page.evaluate(
    () => (window as unknown as { __cspViolations: Array<{ directive: string; uri: string }> }).__cspViolations,
  );
  violations.push(...recorded);
  expect(violations).toEqual([]);
  session.assertClean();
});

test("canvas pointer hover, drag threshold, empty click, and plate picking work interactively", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  const canvas = page.locator("#scene");
  await expect(canvas).toHaveAttribute("data-loop", "idle");
  await expect.poll(() => canvas.evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0))).toBeGreaterThanOrEqual(1);

  const dims = await page.evaluate(() => ({
    colRight: document.querySelector(".orrery-column")!.getBoundingClientRect().right,
    panelLeft: document.querySelector(".catalog-releases")!.getBoundingClientRect().left,
  }));
  const free = computeFreeRect(1440, 900, false, dims.colRight, dims.panelLeft, 0, 900);
  const covers = computeOverviewCoverMetrics(orreryReleases, 1440, 900, free, false, -0.2, "introspection-i-remastered");
  const sunfire = covers.find((cover) => cover.slug === "sunfire")!;
  const moonstone = covers.find((cover) => cover.slug === "moonstone")!;

  const sunX = (sunfire.leftPx + sunfire.rightPx) / 2;
  const sunY = (sunfire.topPx + sunfire.bottomPx) / 2;
  const moonX = (moonstone.leftPx + moonstone.rightPx) / 2;
  const moonY = (moonstone.topPx + moonstone.bottomPx) / 2;

  await page.mouse.move(sunX, sunY);
  await expect(page.locator(".plabel:not(.is-selected)")).toBeVisible();
  await expect(page.locator(".plabel:not(.is-selected)")).toContainText("Sunfire");
  await expect(canvas).toHaveClass(/\bis-hovering\b/);

  // Re-hover another plate then clear hover over the adjacent panel
  await page.mouse.move(moonX, moonY);
  await expect(page.locator(".plabel:not(.is-selected)")).toContainText("Moonstone");

  await page.mouse.move(1300, 400);
  await expect(page.locator(".plabel:not(.is-selected)")).toBeHidden();
  await expect(canvas).not.toHaveClass(/\bis-hovering\b/);

  // Pointer up with no prior canvas pointerdown and drag > 6px should not alter selection
  await page.mouse.click(1300, 400);
  await page.mouse.move(sunX, sunY);
  await page.mouse.down();
  await expect(canvas).toHaveClass(/\bis-dragging\b/);
  await page.mouse.move(sunX + 24, sunY + 18, { steps: 3 });
  await page.mouse.up();
  await expect(canvas).not.toHaveClass(/\bis-dragging\b/);
  await expect(page.locator("#release-introspection-i-remastered")).toBeVisible();

  // Click empty space on canvas keeps current selection without focusing
  await page.mouse.click(free.left + 20, free.top + 20);
  await expect(page.locator("#release-introspection-i-remastered .panel-back")).toBeHidden();

  // Direct canvas click picks Sunfire
  await page.mouse.click(sunX, sunY);
  await expect(page.locator("#release-sunfire")).toBeVisible();
  await expect(page.locator("#release-sunfire .panel-back")).toBeVisible();
  await expect(page).toHaveURL(/#release-sunfire$/);

  await page.keyboard.press("Escape");
  await expect(page.locator("#release-sunfire .panel-back")).toBeHidden();
  // Escape while unfocused stays clean
  await page.keyboard.press("Escape");
  await expect(page.locator("#release-sunfire")).toBeVisible();
  session.assertClean();
});

test("normal-motion flights complete and relayout across desktop and mobile viewports", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page, { url: "/#release-moonstone" });

  await expect(page.locator("#scene")).toHaveAttribute("data-loop", "running");
  await expect(page.locator("#release-moonstone .panel-back")).toBeVisible();

  // Wait for 1200ms focus flight to finish (k >= 1) and unlock OrbitControls
  await page.waitForTimeout(1400);

  // Switch desktop -> mobile while focused (runs mobile focusPose + 600ms flight)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(750);

  // Mobile strip selection scrolls smoothly when reduced motion is off
  await page.locator('.index-link[data-release="idolatry"]').click();
  await expect(page.locator("#release-idolatry")).toBeVisible();
  await page.waitForTimeout(250);

  // Back to system on mobile, then resize back to desktop overview
  await page.locator("#release-idolatry .panel-back").click();
  await expect(page.locator("#release-idolatry .panel-back")).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(750);

  session.assertClean();
});

test("keyboard index, hashchange, visibilitychange, touch hint, and context loss behave cleanly", async ({ page }) => {
  await page.addInitScript(() => {
    const nativeMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = ((query: string) => {
      if (query === "(hover: none)") {
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        } as unknown as MediaQueryList;
      }
      return nativeMatchMedia(query);
    }) as typeof window.matchMedia;

    let hidden = false;
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });
    (window as unknown as { __setDocHidden: (next: boolean) => void }).__setDocHidden = (next: boolean) => {
      hidden = next;
      document.dispatchEvent(new Event("visibilitychange"));
    };
  });

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  await expect(page.locator("#orrery-hint")).toHaveText("Drag to orbit. Tap a cover.");

  // Full index keyboard navigation keys + unhandled key + un-focused target
  const firstLink = page.locator(".index-link").first();
  await firstLink.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#release-moonstone")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#release-introspection-i-remastered")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.locator("#release-sun-original")).toBeVisible();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#release-moon-original")).toBeVisible();
  await page.keyboard.press("Home");
  await expect(page.locator("#release-introspection-i-remastered")).toBeVisible();
  await page.keyboard.press("a");
  await expect(page.locator("#release-introspection-i-remastered")).toBeVisible();

  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    document.querySelector("#catalog-index")!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  await expect(page.locator("#release-introspection-i-remastered .panel-back")).toBeVisible();

  // Hashchange updates and resets focus
  await page.evaluate(() => {
    window.location.hash = "#release-sunfire";
  });
  await expect(page.locator("#release-sunfire")).toBeVisible();
  await page.evaluate(() => {
    window.location.hash = "#other";
  });
  await expect(page.locator("#release-sunfire .panel-back")).toBeVisible();
  await page.evaluate(() => {
    window.location.hash = "#releases";
  });
  await expect(page.locator("#release-sunfire .panel-back")).toBeHidden();

  // Visibility pause/resume in live motion and hidden reduced-motion transition
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("#scene")).toHaveAttribute("data-loop", "running");
  await page.evaluate(() => (window as unknown as { __setDocHidden: (next: boolean) => void }).__setDocHidden(true));
  const frozenRenders = await page.locator("#scene").evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0));
  await page.waitForTimeout(120);
  const whileHiddenRenders = await page.locator("#scene").evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0));
  expect(whileHiddenRenders).toBe(frozenRenders);
  await page.evaluate(() => (window as unknown as { __setDocHidden: (next: boolean) => void }).__setDocHidden(false));
  await expect
    .poll(() => page.locator("#scene").evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0)))
    .toBeGreaterThan(whileHiddenRenders);

  // Mobile reduced-motion index click uses auto scroll behavior
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.index-link[data-release="idolatry"]').click();
  await expect(page.locator("#release-idolatry")).toBeVisible();

  // Flowing text expansion disables then restores Orrery cleanly
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.letterSpacing = "0.18em";
    window.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveClass(/\btext-expanded\b/);
  await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);

  await page.evaluate(() => {
    document.documentElement.style.letterSpacing = "";
    window.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
  await expect(page.locator("#scene")).toHaveAttribute("data-loop", "idle");

  // Graceful fallback on WebGL context loss
  await page.evaluate(() => {
    document.querySelector("#scene")!.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);
  await expect(page.locator(".release-card")).toHaveCount(11);
  session.assertClean();
});
