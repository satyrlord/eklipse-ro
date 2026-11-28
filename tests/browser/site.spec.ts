import { expect, test } from "@playwright/test";
import { orreryReleases } from "../../src/release-catalog.ts";
import { openSite, registerCoverageHook } from "./helpers.ts";

registerCoverageHook();

const requiredViewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "narrow desktop", width: 1100, height: 800 },
  { name: "mobile boundary", width: 760, height: 900 },
  { name: "phone", width: 390, height: 844 },
  { name: "narrow phone", width: 320, height: 640 },
];

for (const viewport of requiredViewports) {
  test(`Orrery viewport ${viewport.name} fits without horizontal overflow or console errors`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const session = await openSite(page);

    await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);

    const overflow = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    const activeCard = page.locator(".release-card:not([hidden])");
    await expect(activeCard).toHaveCount(1);
    await expect(activeCard.locator(".release-title")).toBeVisible();
    await expect(activeCard.locator(".primary-action")).toBeVisible();
    await expect(activeCard.locator(".primary-action")).toBeInViewport();

    const labelSizes = await page.locator(".text-link, .catalog-group h2, .release-meta, .primary-action, .orrery-legend .lg-hint")
      .evaluateAll((nodes) =>
        nodes
          .filter((node) => getComputedStyle(node).display !== "none" && node.getBoundingClientRect().height > 0)
          .map((node) => ({
            text: node.textContent?.trim(),
            fontSize: Number.parseFloat(getComputedStyle(node).fontSize),
          })),
      );

    for (const label of labelSizes) {
      expect(label.fontSize, `${viewport.name}: ${label.text}`).toBeGreaterThanOrEqual(11);
    }

    const headerLogoLoaded = await page.locator(".wordmark-logo").evaluate(
      (node) => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0,
    );
    expect(headerLogoLoaded, `${viewport.name}: official logo image loaded`).toBe(true);

    const typographyCheck = await page.evaluate(() => {
      const projectLink = getComputedStyle(document.querySelector(".project-link")!);
      const edition = getComputedStyle(document.querySelector(".release-title small")!);
      const body = getComputedStyle(document.body);
      return {
        projectLinkTransform: projectLink.textTransform,
        projectLinkFont: projectLink.fontFamily,
        editionFont: edition.fontFamily,
        bodyFont: body.fontFamily,
      };
    });
    expect(typographyCheck.projectLinkTransform).toBe("none");
    expect(typographyCheck.projectLinkFont).toContain("Inter");
    expect(typographyCheck.editionFont).toContain("Inter");
    expect(typographyCheck.editionFont).not.toMatch(/(?:^|,\s*)(?:"?georgia"?|"?times new roman"?|serif)\b/i);
    expect(typographyCheck.bodyFont).toContain("Inter");

    session.assertClean();
  });
}

test("keyboard navigation reaches every Bandcamp album page with visible focus and 44px targets", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#releases")).toBeFocused();
  const skipTargetFocus = await page.locator("#releases").evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
      boxShadow: style.boxShadow,
    };
  });
  expect(skipTargetFocus.outlineStyle).toBe("solid");
  expect(skipTargetFocus.outlineWidth).toBeGreaterThanOrEqual(3);
  expect(skipTargetFocus.boxShadow).not.toBe("none");

  const indexClearance = await page.evaluate(() => {
    const nav = document.querySelector("#catalog-index")!.getBoundingClientRect();
    const links = [...document.querySelectorAll("#catalog-index .index-link")];
    const first = links[0]!.getBoundingClientRect();
    const last = links.at(-1)!.getBoundingClientRect();
    return {
      firstLeft: first.left - nav.left,
      lastLeft: last.left - nav.left,
      lastBottom: nav.bottom - last.bottom,
    };
  });
  expect(indexClearance.firstLeft).toBeGreaterThanOrEqual(7);
  expect(indexClearance.lastLeft).toBeGreaterThanOrEqual(7);
  expect(indexClearance.lastBottom).toBeGreaterThanOrEqual(7);

  const firstIndexLink = page.locator(".index-link").first();
  await firstIndexLink.focus();

  for (let i = 0; i < orreryReleases.length; i += 1) {
    const release = orreryReleases[i]!;
    const currentIndex = page.locator(`.index-link[data-release="${release.slug}"]`);
    await expect(currentIndex).toBeFocused();
    await expect(currentIndex).toHaveAttribute("aria-current", "true");

    const indexFocusStyle = await currentIndex.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
        boxShadow: style.boxShadow,
        height: node.getBoundingClientRect().height,
      };
    });
    expect(indexFocusStyle.outlineStyle).toBe("solid");
    expect(indexFocusStyle.outlineWidth).toBeGreaterThanOrEqual(3);
    expect(indexFocusStyle.boxShadow).not.toBe("none");
    expect(indexFocusStyle.height).toBeGreaterThanOrEqual(44);

    const activeAction = page.locator(`#release-${release.slug} .primary-action`);
    await expect(activeAction).toBeVisible();
    await expect(activeAction).toHaveAttribute("href", release.href);
    await activeAction.focus();

    const actionFocusStyle = await activeAction.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
        boxShadow: style.boxShadow,
        height: node.getBoundingClientRect().height,
      };
    });
    expect(actionFocusStyle.outlineStyle).toBe("solid");
    expect(actionFocusStyle.outlineWidth).toBeGreaterThanOrEqual(3);
    expect(actionFocusStyle.boxShadow).not.toBe("none");
    expect(actionFocusStyle.height).toBeGreaterThanOrEqual(44);

    if (i < orreryReleases.length - 1) {
      await currentIndex.focus();
      await page.keyboard.press("ArrowDown");
    }
  }

  session.assertClean();
});

test("enlarged text up to 200 percent switches cleanly to the flowing base document", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await openSite(page);

  for (const width of [320, 390, 760, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const percent of [125, 150, 200]) {
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = `${size}%`;
      }, percent);
      await expect(page.locator("html")).toHaveClass(/\btext-expanded\b/);
      await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);

      const overflow = await page.evaluate(() => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const clipped: string[] = [];
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (!node.textContent?.trim() || node.parentElement?.closest("svg, script, style, .skip-link, .sr-only")) {
            continue;
          }
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (rect.width && (rect.left < -1 || rect.right > innerWidth + 1)) {
              clipped.push(node.textContent.trim());
            }
          }
        }
        return {
          clipped,
          scrollOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        };
      });

      expect(overflow.clipped, `${width}px at ${percent}% text`).toEqual([]);
      expect(overflow.scrollOverflow, `${width}px at ${percent}% scrollWidth`).toBe(false);
      await expect(page.locator(".release-card:not([hidden])")).toHaveCount(11);
      const playerBox = await page.locator("#release-introspection-i-remastered .bandcamp-player").boundingBox();
      expect(playerBox!.width, `${width}px at ${percent}% player maxWidth`).toBeLessThanOrEqual(701);
      expect(playerBox!.height, `${width}px at ${percent}% player height`).toBeLessThanOrEqual(122);
    }
  }

  await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  await expect(page.locator("html")).not.toHaveClass(/\btext-expanded\b/);
  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
  session.assertClean();
});

test("increased user text spacing switches to the flowing base document without clipping", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await openSite(page);

  const spacingTag = await page.addStyleTag({
    content: "body, body * { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }",
  });

  await expect(page.locator("html")).toHaveClass(/\btext-expanded\b/);
  await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);

  for (const width of [320, 390, 760, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const scrollOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(scrollOverflow, `${width}px with increased text spacing`).toBe(false);
  }

  await spacingTag.evaluate((node) => node.parentNode?.removeChild(node));
  await expect(page.locator("html")).not.toHaveClass(/\btext-expanded\b/);
  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
  session.assertClean();
});

test.describe("JavaScript disabled", () => {
  test.use({ javaScriptEnabled: false });

  test("preserves readable catalog, latest release in first viewport, and fragment links", async ({ page }) => {
    await page.route("https://bandcamp.com/**", (route) => route.abort());
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await page.goto("/", { waitUntil: "domcontentloaded" });

      await expect(page.locator(".release-card")).toHaveCount(11);
      await expect(page.locator(".bandcamp-player")).toHaveCount(8);
      await expect(page.locator(".bandcamp-player").first()).toBeVisible();
      await expect(page.locator("#release-introspection-i-remastered")).toBeInViewport();
      await expect(page.locator("#release-introspection-i-remastered .release-title")).toContainText("Introspection I");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `${viewport.width}px no-JS overflow`).toBe(false);

      await page.locator('.index-link[data-release="moon-original"]').click();
      await expect(page).toHaveURL(/#release-moon-original$/);
      await expect(page.locator("#release-moon-original")).toBeInViewport();
    }
  });
});

test("a failed script preserves readable catalog content and recovers on reload", async ({ page }) => {
  let sceneRequests = 0;
  await page.route("**/assets/scene-*.js", (route) => {
    sceneRequests += 1;
    return route.abort();
  });
  await page.route("https://bandcamp.com/**", (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.waitForTimeout(250);

  await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);
  await expect(page.locator(".release-card:not([hidden])")).toHaveCount(11);
  expect(sceneRequests).toBe(1);
  await page.unroute("**/assets/scene-*.js");

  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/", { waitUntil: "networkidle" });

  await expect(page.locator("html")).not.toHaveClass(/\borrery-on\b/);
  await expect(page.locator(".release-card")).toHaveCount(11);
  await expect(page.locator("#release-introspection-i-remastered")).toBeInViewport();

  await page.unroute("**/assets/*.js");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveClass(/\borrery-on\b/);
});

test("daisyUI action theme and static 404 page keep eklipse contract", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const session = await openSite(page);

  await expect(page.locator("html")).toHaveAttribute("data-theme", "eklipse");
  const action = page.locator(".release-card:not([hidden]) .primary-action");
  await expect(action).toHaveClass(/\bbtn-primary\b/);

  const style = await action.evaluate((node) => {
    const computed = getComputedStyle(node);
    return {
      backgroundColor: computed.backgroundColor,
      borderRadius: computed.borderRadius,
      boxShadow: computed.boxShadow,
      color: computed.color,
      minHeight: Number.parseFloat(computed.minHeight),
    };
  });

  expect(style).toEqual({
    backgroundColor: "rgb(255, 103, 72)",
    borderRadius: "0px",
    boxShadow: "none",
    color: "rgb(8, 7, 6)",
    minHeight: 52,
  });
  session.assertClean();

  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/404.html");
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press("Tab");
  const returnLink = page.getByRole("link", { name: "Return to eklipse" });
  await expect(returnLink).toBeFocused();
  await expect(returnLink).toHaveAttribute("href", "/");
  const returnTypography = await returnLink.evaluate((node) => {
    const computed = getComputedStyle(node);
    return {
      textTransform: computed.textTransform,
      fontFamily: computed.fontFamily,
    };
  });
  expect(returnTypography.textTransform).toBe("none");
  expect(returnTypography.fontFamily).toContain("Inter");
  const errorLogoLoaded = await page.locator(".brand-logo").evaluate(
    (node) => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0,
  );
  expect(errorLogoLoaded).toBe(true);
  const returnFocusStyle = await returnLink.evaluate((node) => {
    const computed = getComputedStyle(node);
    return {
      outlineStyle: computed.outlineStyle,
      outlineWidth: computed.outlineWidth,
      outlineOffset: computed.outlineOffset,
      boxShadow: computed.boxShadow,
    };
  });
  expect(returnFocusStyle).toEqual({
    outlineStyle: "solid",
    outlineWidth: "3px",
    outlineOffset: "4px",
    boxShadow: "rgb(8, 7, 6) 0px 0px 0px 6px",
  });

  for (const width of [280, 320, 480, 820, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const percent of [100, 125, 150, 200]) {
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = `${size}%`;
      }, percent);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      expect(overflow, `404 ${width}px at ${percent}%`).toBe(false);
      await returnLink.evaluate((node) => node.blur());
      await returnLink.focus();
      await expect(returnLink).toBeInViewport();
    }
  }
});
