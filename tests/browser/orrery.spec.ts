import { expect, test } from "@playwright/test";
import { orreryReleases } from "../../src/release-catalog.ts";
import { computeFreeRect } from "../../src/orrery/layout.ts";
import { computeOverviewCoverMetrics } from "../helpers/orrery-metrics.ts";
import { openSite, readProductionCsp, registerCoverageHook } from "./helpers.ts";

registerCoverageHook();
// SwiftShader compiles and runs the ray-traced black hole on CPU, so allow headroom beyond the 60s shader wait.
test.describe.configure({ timeout: 90_000 });

test("WebGL Orrery renders cover plates and unobstructed desktop orbits", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
  await expect(page.locator("#scene")).toBeVisible();
  await expect.poll(() => page.locator("#scene").evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0))).toBeGreaterThanOrEqual(1);
  // The stand-in shadow shows first. The ray-traced black hole replaces it after its shader compiles.
  await expect(page.locator("#scene")).toHaveAttribute("data-black-hole", "live", { timeout: 60_000 });

  // The orrery is atmosphere, not a chart: no year axis, no legend keys, no selected-plate label
  await expect(page.locator(".ylabel")).toHaveCount(0);
  await expect(page.locator(".plabel.is-selected")).toHaveCount(0);
  await expect(page.locator("#orrery-hint")).toHaveText(/^Drag to orbit · (click|tap) a cover or title$/);

  const desktopDims = await page.evaluate(() => ({
    colRight: document.querySelector(".orrery-column")!.getBoundingClientRect().right,
    panelLeft: document.querySelector(".catalog-releases")!.getBoundingClientRect().left,
  }));
  const desktopFree = computeFreeRect(1440, 900, false, desktopDims.colRight, desktopDims.panelLeft, 0, 900);
  const desktopCovers = computeOverviewCoverMetrics(orreryReleases, 1440, 900, desktopFree, false);

  for (const cover of desktopCovers) {
    expect(cover.worstOrbitWidthPx, `${cover.slug} desktop plate width`).toBeGreaterThanOrEqual(48);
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
    expect(cover.worstOrbitWidthPx, `${cover.slug} mobile plate width`).toBeGreaterThanOrEqual(44);
  }

  session.assertClean();
});

test("phone bottom sheet starts collapsed and expands on toggle", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  const session = await openSite(page);

  await expect(page.locator(".site-header .project-summary")).toBeVisible();
  await expect(page.locator(".site-header .project-origin")).toBeVisible();
  const stripScrollLeft = await page.locator("#catalog-index").evaluate((node) => node.scrollLeft);
  expect(stripScrollLeft).toBe(0);

  const card = page.locator("#release-introspection-i-remastered");
  const toggle = card.locator(".sheet-toggle");
  const details = card.locator(".release-details");
  const action = card.locator(".primary-action");

  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveText("Listen");
  await expect(details).toBeHidden();
  await expect(action).toBeVisible();

  const toggleBox = (await toggle.boundingBox())!;
  expect(toggleBox.height).toBeGreaterThanOrEqual(44);
  expect(toggleBox.width).toBeGreaterThanOrEqual(44);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveText("Hide");
  await expect(details).toBeVisible();
  await expect(card.locator(".release-description")).toBeVisible();
  await expect(card.locator(".bandcamp-player")).toBeVisible();
  await expect(action).toBeVisible();

  const detailsBox = (await details.boundingBox())!;
  const actionBox = (await action.boundingBox())!;
  expect(detailsBox.y).toBeLessThan(actionBox.y);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(details).toBeHidden();

  await page.locator('.index-link[data-release="moon-original"]').click();
  const archiveCard = page.locator("#release-moon-original");
  await expect(archiveCard.locator(".sheet-toggle")).toBeHidden();
  await expect(archiveCard.locator(".release-relation")).toBeVisible();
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

  await page.locator("#release-moonstone .release-relation").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#release-moon-original$/);
  await expect(page.locator("#release-moon-original")).toBeVisible();
  await expect(page.locator("#release-moon-original .release-cover-link")).toBeFocused();
  expect(session.bandcampRequests).toHaveLength(1);

  await page.keyboard.press("Escape");
  await expect(page.locator("#release-moon-original .panel-back")).toBeHidden();
  await expect(page.locator("#legend")).toHaveAttribute("aria-hidden", "true");
  const hintTransition = await page.locator("#orrery-hint").evaluate((node) => getComputedStyle(node).transitionDuration);
  expect(hintTransition).toBe("0s");
  expect(page.url()).not.toContain("#release-");
  session.assertClean();
});

test("reduced motion stops the animation loop and responds to live media changes", async ({ page }) => {
  await page.addInitScript(() => {
    const states: string[] = [];
    (window as unknown as { __blackHoleStates: string[] }).__blackHoleStates = states;
    const observe = () => {
      const scene = document.querySelector<HTMLElement>("#scene");
      if (!scene) {
        return;
      }
      if (scene.dataset.blackHole) {
        states.push(scene.dataset.blackHole);
      }
      new MutationObserver((records) => {
        for (const record of records) {
          if (record.oldValue) {
            states.push(record.oldValue);
          }
        }
        if (scene.dataset.blackHole) {
          states.push(scene.dataset.blackHole);
        }
      }).observe(scene, { attributes: true, attributeFilter: ["data-black-hole"], attributeOldValue: true });
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", observe, { once: true });
    } else {
      observe();
    }
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  const canvas = page.locator("#scene");
  await expect(canvas).toHaveAttribute("data-loop", "idle");
  // With reduced motion, the ray-traced black hole replaces the stand-in in one render, without a fade.
  await expect(canvas).toHaveAttribute("data-black-hole", "live", { timeout: 60_000 });
  const blackHoleStates = await page.evaluate(
    () => (window as unknown as { __blackHoleStates: string[] }).__blackHoleStates,
  );
  expect(blackHoleStates).not.toContain("fading");
  expect(blackHoleStates.at(-1)).toBe("live");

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
  const latest = covers.find((cover) => cover.slug === "introspection-i-remastered")!;
  const sunfire = covers.find((cover) => cover.slug === "sunfire")!;
  const moonstone = covers.find((cover) => cover.slug === "moonstone")!;

  const latestX = (latest.leftPx + latest.rightPx) / 2;
  const latestY = (latest.topPx + latest.bottomPx) / 2;
  const sunX = (sunfire.leftPx + sunfire.rightPx) / 2;
  const sunY = (sunfire.topPx + sunfire.bottomPx) / 2;
  const moonX = (moonstone.leftPx + moonstone.rightPx) / 2;
  const moonY = (moonstone.topPx + moonstone.bottomPx) / 2;

  await page.mouse.move(latestX, latestY);
  await expect(page.locator(".plabel")).toBeVisible();
  await expect(page.locator(".plabel")).toContainText("Introspection I");
  const hoverYearNumeric = await page.locator(".plabel b").evaluate((node) => getComputedStyle(node).fontVariantNumeric);
  expect(hoverYearNumeric).toBe("tabular-nums");

  await page.mouse.move(sunX, sunY);
  await expect(page.locator(".plabel:not(.is-selected)")).toBeVisible();
  await expect(page.locator(".plabel:not(.is-selected)")).toContainText("Sunfire");
  await expect(canvas).toHaveClass(/\bis-hovering\b/);

  // Secondary mouse click does not pick a plate
  await page.mouse.click(sunX, sunY, { button: "right" });
  await expect(page.locator("#release-introspection-i-remastered")).toBeVisible();

  // Re-hover another plate then clear hover over a neutral panel area
  await page.mouse.move(moonX, moonY);
  await expect(page.locator(".plabel:not(.is-selected)")).toContainText("Moonstone");

  await page.mouse.move(1300, 240);
  await expect(page.locator(".plabel:not(.is-selected)")).toBeHidden();
  await expect(canvas).not.toHaveClass(/\bis-hovering\b/);

  // Pointer up with no prior canvas pointerdown and drag > 6px should not alter selection
  await page.mouse.click(1300, 240);
  await page.mouse.move(sunX, sunY);
  await page.mouse.down();
  await expect(canvas).toHaveClass(/\bis-dragging\b/);
  await expect(canvas).not.toHaveClass(/\bis-hovering\b/);
  await expect(page.locator(".plabel")).toBeHidden();
  const dragCursor = await canvas.evaluate((node) => getComputedStyle(node).cursor);
  expect(dragCursor).toBe("grabbing");
  await page.mouse.move(sunX + 24, sunY + 18, { steps: 3 });
  await page.mouse.up();
  await expect(canvas).not.toHaveClass(/\bis-dragging\b/);
  await expect(page.locator("#release-introspection-i-remastered")).toBeVisible();

  // Click empty space on canvas keeps current selection without focusing
  await page.mouse.click(free.left + 20, free.top + 20);
  await expect(page.locator("#release-introspection-i-remastered .panel-back")).toBeHidden();

  // Pointercancel (CDP touchCancel) and window blur recover drag state cleanly
  const dragX = Math.round(free.left + 40);
  const dragY = Math.round(free.top + 80);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: dragX, y: dragY, id: 1 }],
  });
  await expect(canvas).toHaveClass(/\bis-dragging\b/);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchCancel",
    touchPoints: [],
  });
  await expect(canvas).not.toHaveClass(/\bis-dragging\b/);
  await cdp.detach();

  await page.mouse.move(dragX, dragY);
  await page.mouse.down();
  await expect(canvas).toHaveClass(/\bis-dragging\b/);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("blur"));
  });
  await expect(canvas).not.toHaveClass(/\bis-dragging\b/);
  await page.mouse.up();

  // Direct canvas click picks Sunfire
  await page.mouse.click(sunX, sunY);
  await expect(page.locator("#release-sunfire")).toBeVisible();
  await expect(page.locator("#release-sunfire .panel-back")).toBeVisible();
  await expect(page).toHaveURL(/#release-sunfire$/);

  // Empty-canvas click exits focus pose
  await page.mouse.click(free.left + 20, free.top + 20);
  await expect(page.locator("#release-sunfire .panel-back")).toBeHidden();
  expect(page.url()).not.toContain("#release-");

  // Re-focus Sunfire and press Escape -> restores focus to active index link.
  // Unfocus keeps the camera azimuth, so the overview coordinates above no longer apply.
  await page.locator('.index-link[data-release="sunfire"]').click();
  await expect(page.locator("#release-sunfire .panel-back")).toBeVisible();
  await page.locator("#release-sunfire .panel-back").focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("#release-sunfire .panel-back")).toBeHidden();
  await expect(page.locator('.index-link[data-release="sunfire"]')).toBeFocused();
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

  // Interrupt an active overview flight with a drag and confirm the first drag orbits immediately
  await page.goto("/", { waitUntil: "networkidle" });
  const dims = await page.evaluate(() => ({
    colRight: document.querySelector(".orrery-column")!.getBoundingClientRect().right,
    panelLeft: document.querySelector(".catalog-releases")!.getBoundingClientRect().left,
  }));
  const free = computeFreeRect(1440, 900, false, dims.colRight, dims.panelLeft, 0, 900);
  const initialSunfire = computeOverviewCoverMetrics(orreryReleases, 1440, 900, free, false).find(
    (cover) => cover.slug === "sunfire",
  )!;
  const sunX = (initialSunfire.leftPx + initialSunfire.rightPx) / 2;
  const sunY = (initialSunfire.topPx + initialSunfire.bottomPx) / 2;
  await page.mouse.move(650, 450);
  await page.mouse.down();
  await page.mouse.move(930, 450, { steps: 6 });
  await page.mouse.up();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.mouse.move(sunX, sunY);
  // Confirm Sunfire moved away from its pre-drag screen position (another plate or empty space may now sit there).
  await expect(page.locator('.plabel[data-slug="sunfire"]')).toBeHidden();

  // Mobile deep link scrolls active index link into strip bounds
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#release-sun-original", { waitUntil: "networkidle" });
  const deepLinkInStrip = await page.evaluate(() => {
    const nav = document.querySelector("#catalog-index")!.getBoundingClientRect();
    const active = document.querySelector('.index-link[data-release="sun-original"]')!.getBoundingClientRect();
    return active.left >= nav.left && active.right <= nav.right;
  });
  expect(deepLinkInStrip).toBe(true);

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

  await expect(page.locator("#orrery-hint")).toHaveText("Drag to orbit · tap a cover or title");

  // Full index keyboard navigation keys + debounced Bandcamp loading + live status
  const firstLink = page.locator(".index-link").first();
  await firstLink.focus();
  // Keyboard focus on an index link shows the hover label of its plate without a selection
  await expect(page.locator(".plabel:not(.is-selected)")).toContainText("Introspection I");
  await expect(page.locator("#release-introspection-i-remastered .panel-back")).toBeHidden();
  const requestsBeforeRapidStep = session.bandcampRequests.length;
  const stepSnapshot = await page.evaluate(() => {
    for (let i = 0; i < 3; i += 1) {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    }
    const card = document.querySelector<HTMLElement>("#release-nostalgia-remastered");
    const statusText = document.querySelector("#orrery-status")?.textContent ?? "";
    const loadedSrcs = [...document.querySelectorAll<HTMLIFrameElement>(".bandcamp-player")]
      .map((frame) => frame.getAttribute("src") ?? "")
      .filter((src) => src.length > 0);
    return {
      activeVisible: Boolean(card && !card.hidden),
      statusText,
      loadedSrcs,
    };
  });
  expect(stepSnapshot.activeVisible).toBe(true);
  // Rapid steps announce nothing until they settle, then announce only the final release once
  expect(stepSnapshot.statusText).not.toMatch(/Moonstone|Sunfire|Nostalgia/);
  await expect(page.locator("#orrery-status")).toHaveText(/^Selected Nostalgia/);
  expect(stepSnapshot.loadedSrcs).toEqual([]);
  await expect.poll(() => session.bandcampRequests.length).toBe(requestsBeforeRapidStep + 1);
  expect(session.bandcampRequests.at(-1)).toContain("album=3728766971");

  // Skip link moves focus to #releases without unfocusing active plate
  await page.locator(".skip-link").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#releases")).toBeFocused();
  await expect(page.locator("#release-nostalgia-remastered .panel-back")).toBeVisible();

  // Desktop 1100x800 fits all index items cleanly without clipping
  await page.setViewportSize({ width: 1100, height: 800 });
  const laptopOverflow = await page.locator("#catalog-index").evaluate((node) => node.scrollHeight <= node.clientHeight + 2);
  expect(laptopOverflow).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });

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

  // Flowing text expansion disables then restores Orrery cleanly while preserving hash target
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.letterSpacing = "0.18em";
    window.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveClass(/\btext-expanded\b/);
  await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);
  await expect(page.locator("html")).not.toHaveClass(/\borrery-drawn\b/);
  await expect(page.locator(".space-backdrop")).toBeVisible();
  await page.locator('.index-link[data-release="moonstone"]').click();
  await expect(page).toHaveURL(/#release-moonstone$/);

  await page.evaluate(() => {
    document.documentElement.style.letterSpacing = "";
    window.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
  await expect(page.locator("#release-moonstone")).toBeVisible();
  await expect(page.locator("#release-moonstone .panel-back")).toBeVisible();
  await expect(page.locator("#scene")).toHaveAttribute("data-loop", "idle");

  // Navigating to #releases while text-expanded clears focus pose when Orrery resumes
  await page.evaluate(() => {
    document.documentElement.style.letterSpacing = "0.18em";
    window.dispatchEvent(new Event("resize"));
    window.location.hash = "#releases";
  });
  await expect(page.locator("html")).toHaveClass(/\btext-expanded\b/);
  await page.evaluate(() => {
    document.documentElement.style.letterSpacing = "";
    window.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
  await expect(page.locator("#release-moonstone .panel-back")).toBeHidden();

  // Graceful fallback on WebGL context loss
  await page.evaluate(() => {
    document.querySelector("#scene")!.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);
  await expect(page.locator("html")).not.toHaveClass(/\borrery-drawn\b/);
  await expect(page.locator(".space-backdrop")).toBeVisible();
  await expect(page.locator(".release-card")).toHaveCount(11);
  session.assertClean();
});

test("static backdrop stays visible until the Orrery canvas draws its first frame", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const consoleErrors: string[] = [];
  const localRequestFailures: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    const loc = message.location().url;
    if (message.type() === "error" && (!loc || loc.startsWith("http://127.0.0.1:4173"))) {
      consoleErrors.push(message.text());
    }
  });
  page.on("requestfailed", (request) => {
    if (request.url().startsWith("http://127.0.0.1:4173")) {
      localRequestFailures.push(`${request.url()}: ${request.failure()?.errorText}`);
    }
  });
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  let releaseScene!: () => void;
  const sceneHeld = new Promise<void>((resolve) => {
    releaseScene = resolve;
  });
  let sceneRequested!: () => void;
  const sceneRequest = new Promise<void>((resolve) => {
    sceneRequested = resolve;
  });
  // Hold the scene chunk, so the page stays in the state before the first frame.
  await page.route("**/assets/scene-*.js", async (route) => {
    sceneRequested();
    await sceneHeld;
    await route.fallback();
  });
  await page.route("https://bandcamp.com/**", (route) => route.abort());

  try {
    await page.goto("/");
    await sceneRequest;

    await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
    await expect(page.locator("html")).not.toHaveClass(/\borrery-drawn\b/);
    await expect(page.locator(".space-backdrop")).toBeVisible();

    releaseScene();
    await expect(page.locator("html")).toHaveClass(/\borrery-drawn\b/);
    await expect(page.locator(".space-backdrop")).toBeHidden();
    expect(await page.locator("#scene").evaluate((node) => Number((node as HTMLElement).dataset.renders ?? 0))).toBeGreaterThanOrEqual(1);
    await expect(page.locator("#scene")).toHaveAttribute("data-black-hole", /^(placeholder|fading|live)$/);
    expect(consoleErrors, "console errors").toEqual([]);
    expect(localRequestFailures, "local request failures").toEqual([]);
    expect(pageErrors, "uncaught page errors").toEqual([]);
  } finally {
    releaseScene();
    await page.unroute("**/assets/scene-*.js");
  }
});
