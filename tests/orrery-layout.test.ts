import assert from "node:assert/strict";
import { test } from "vitest";
import { orreryReleases } from "../src/release-catalog.ts";
import {
  YEAR_BOTTOM,
  YEAR_BREAK_HIGH,
  YEAR_BREAK_LOW,
  YEAR_TOP,
  computeFocusDistance,
  computeFreeRect,
  computeOverviewDistance,
  computeViewOffset,
  easeInOutCubic,
  hexToRgbUnit,
  orbitAngularSpeed,
  plateWorldSize,
  radiusOfYear,
  seededRandom,
  yearValue,
} from "../src/orrery/layout.ts";
import { computeOverviewCoverMetrics } from "./helpers/orrery-metrics.ts";

test("yearValue maps current ISO dates accurately and places archive editions mid-year", () => {
  const latest = orreryReleases[0]!;
  assert.ok(yearValue(latest) > 2026.15 && yearValue(latest) < 2026.2);

  const sunOriginal = orreryReleases.find((release) => release.slug === "sun-original")!;
  assert.equal(yearValue(sunOriginal), 2006.5);
});

test("broken year axis compresses empty 2012-2019 years while staying strictly decreasing with year", () => {
  const r2027 = radiusOfYear(YEAR_TOP);
  const r2020 = radiusOfYear(YEAR_BREAK_HIGH);
  const r2012 = radiusOfYear(YEAR_BREAK_LOW);
  const r2006 = radiusOfYear(YEAR_BOTTOM);

  assert.ok(r2027 < r2020);
  assert.ok(r2020 < r2012);
  assert.ok(r2012 < r2006);
  // 8 empty years (2020 -> 2012) occupy less radial space than an uncompressed 8-year linear span
  assert.ok(r2012 - r2020 < 2.0);
  // Linear bands preserve consistent year spacing above and below the break
  assert.ok(Math.abs((radiusOfYear(2024) - radiusOfYear(2025)) - (radiusOfYear(2007) - radiusOfYear(2008))) < 1e-9);
});

test("Keplerian angular speed decreases strictly with orbit radius", () => {
  const innerOmega = orbitAngularSpeed(radiusOfYear(2026));
  const outerOmega = orbitAngularSpeed(radiusOfYear(2006));
  assert.ok(innerOmega > outerOmega);
  assert.ok(Math.abs(orbitAngularSpeed(4) - 0.5 / 8) < 1e-12);
});

test("freeRect and view offset adapt to desktop panels and mobile sheet chrome", () => {
  const desktopFree = computeFreeRect(1440, 900, false, 296, 1056, 0, 900);
  assert.deepEqual(desktopFree, { left: 296, right: 1056, top: 0, bottom: 900 });
  assert.deepEqual(computeViewOffset(1440, 900, desktopFree), { x: 44, y: 0 });

  const mobileFree = computeFreeRect(390, 844, true, 0, 390, 56, 600);
  assert.deepEqual(mobileFree, { left: 0, right: 390, top: 80, bottom: 600 });
});

test("overview cover metrics keep covers readable and desktop orbits unobstructed", () => {
  const desktopFree = computeFreeRect(1440, 900, false, 296, 1056, 0, 900);
  const desktopMetrics = computeOverviewCoverMetrics(orreryReleases, 1440, 900, desktopFree, false);
  const freeWidth = desktopFree.right - desktopFree.left;

  for (const metric of desktopMetrics) {
    assert.ok(metric.worstOrbitWidthPx >= 96, `${metric.slug} worst-case width ${metric.worstOrbitWidthPx}px < 96px`);
    assert.ok(metric.leftPx >= desktopFree.left, `${metric.slug} clips left edge of freeRect`);
    assert.ok(metric.rightPx <= desktopFree.right, `${metric.slug} clips right edge of freeRect`);
    assert.ok(metric.orbitRadiusPx * 2 <= freeWidth, `${metric.slug} orbit extends under desktop panels`);
  }

  const mobileFree = computeFreeRect(390, 844, true, 0, 390, 56, 610);
  const mobileMetrics = computeOverviewCoverMetrics(orreryReleases, 390, 844, mobileFree, true);
  for (const metric of mobileMetrics) {
    assert.ok(metric.worstOrbitWidthPx >= 56, `${metric.slug} mobile worst-case width ${metric.worstOrbitWidthPx}px < 56px`);
  }
});

test("camera helpers, easing, RNG, and hex conversion produce deterministic bounded values", () => {
  const free = computeFreeRect(1440, 900, false, 296, 1056, 0, 900);
  const overview = computeOverviewDistance(900, free, false);
  const focus = computeFocusDistance(plateWorldSize(5.2, false), 900, free, false);
  assert.ok(overview.distance > focus);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);

  const a = seededRandom(42);
  const b = seededRandom(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.deepEqual(hexToRgbUnit("#ff6748"), [1, 103 / 255, 72 / 255]);
});
