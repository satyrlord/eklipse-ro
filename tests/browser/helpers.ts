import { expect, test, type ConsoleMessage, type Page, type Request, type Route } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

export function registerCoverageHook(): void {
  test.afterEach(async ({ page }, testInfo) => {
    const pathname = new URL(page.url() || "http://127.0.0.1:4173/").pathname;
    if (process.env.VITE_COVERAGE !== "true" || pathname === "/404.html") {
      return;
    }

    const coverage = await page.evaluate(() => (globalThis as { __coverage__?: unknown }).__coverage__);
    if (!coverage) {
      return;
    }

    const outputDirectory = process.env.NYC_OUTPUT_DIR ?? "tmp/coverage/browser/.nyc_output";
    const safeTestId = testInfo.testId.replace(/[^a-z0-9.-]+/gi, "-");
    await mkdir(outputDirectory, { recursive: true });
    await writeFile(
      resolve(outputDirectory, `${process.pid}-${testInfo.project.name}-${testInfo.workerIndex}-${safeTestId}.json`),
      JSON.stringify(coverage),
    );
  });
}

export async function readProductionCsp(): Promise<string> {
  const htaccess = await readFile(new URL("../../public/.htaccess", import.meta.url), "utf8");
  const match = htaccess.match(/^\s*Header always set Content-Security-Policy "([^"]+)"/m);
  if (!match) {
    throw new Error("Could not find Content-Security-Policy in public/.htaccess");
  }
  return match[1]!;
}

export interface SiteSession {
  bandcampRequests: string[];
  consoleWarnings: string[];
  assertClean: () => void;
}

export async function openSite(
  page: Page,
  options: { url?: string; cspHeader?: string } = {},
): Promise<SiteSession> {
  const consoleErrors: string[] = [];
  const consoleWarnings: string[] = [];
  const localRequestFailures: string[] = [];
  const pageErrors: string[] = [];
  const bandcampRequests: string[] = [];

  page.on("console", (message: ConsoleMessage) => {
    const text = message.text();
    const loc = message.location().url;
    if (message.type() === "error" && (!loc || loc.startsWith("http://127.0.0.1:4173"))) {
      consoleErrors.push(text);
    } else if (message.type() === "warning" && (!loc || loc.startsWith("http://127.0.0.1:4173"))) {
      consoleWarnings.push(text);
    }
  });

  page.on("requestfailed", (request: Request) => {
    if (request.url().startsWith("http://127.0.0.1:4173")) {
      localRequestFailures.push(`${request.url()}: ${request.failure()?.errorText}`);
    }
  });

  page.on("pageerror", (error: Error) => {
    pageErrors.push(error.message);
  });

  if (options.cspHeader) {
    const csp = options.cspHeader;
    await page.route("http://127.0.0.1:4173/**", async (route: Route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          "content-security-policy": csp,
        },
      });
    });
  }

  await page.route("https://bandcamp.com/**", (route: Route) => {
    bandcampRequests.push(route.request().url());
    return route.abort();
  });

  await page.goto(options.url ?? "/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);

  return {
    bandcampRequests,
    consoleWarnings,
    assertClean: () => {
      expect(consoleErrors, "console errors").toEqual([]);
      expect(localRequestFailures, "local request failures").toEqual([]);
      expect(pageErrors, "uncaught page errors").toEqual([]);
    },
  };
}
