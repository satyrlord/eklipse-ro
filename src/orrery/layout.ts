import type { OrreryRelease } from "../release-catalog.ts";

export const YEAR_TOP = 2027;
export const YEAR_BREAK_HIGH = 2020;
export const YEAR_BREAK_LOW = 2011;
export const YEAR_BOTTOM = 2006;

const INNER_RADIUS = 5.4;
const YEAR_STEP = 0.68;
const BREAK_GAP = 1.3;

const ORBIT_OMEGA_SCALE = 0.15;

// Black-hole scale in world units. One Schwarzschild radius sets the other black-hole sizes.
export const SCHWARZSCHILD_RADIUS = 0.38;
// A non-rotating black hole casts a shadow with a radius of 3 * sqrt(3) / 2 Schwarzschild radii.
export const SHADOW_RADIUS = ((3 * Math.sqrt(3)) / 2) * SCHWARZSCHILD_RADIUS;
// The accretion disk starts at the innermost stable circular orbit, 3 Schwarzschild radii.
export const DISK_INNER_RADIUS = 3 * SCHWARZSCHILD_RADIUS;
export const DISK_OUTER_RADIUS = 3.9;
// The shader traces only rays that pass nearer than this radius. Other rays get no disk light.
export const DISK_LIGHT_RADIUS = DISK_OUTER_RADIUS * 1.25;
// The lensing sphere encloses all traced rays. Ray integration starts at its surface.
export const LENSING_RADIUS = 5.6;

export const CAMERA_FOV_DEG = 38;
export const DESKTOP_BREAKPOINT = 760;
export const DRAG_CLICK_THRESHOLD_PX = 6;

export interface RectBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function yearValue(release: Pick<OrreryRelease, "datetime" | "year" | "kind">): number {
  if (release.kind === "archive") {
    return release.year + 0.5;
  }
  const timestamp = Date.parse(`${release.datetime}T00:00:00Z`);
  const utcYear = new Date(timestamp).getUTCFullYear();
  const yearStart = Date.UTC(utcYear, 0, 1);
  const yearEnd = Date.UTC(utcYear + 1, 0, 1);
  return utcYear + (timestamp - yearStart) / (yearEnd - yearStart);
}

export function radiusOfYear(year: number): number {
  if (year >= YEAR_BREAK_HIGH) {
    return INNER_RADIUS + (YEAR_TOP - year) * YEAR_STEP;
  }
  const breakHighRadius = INNER_RADIUS + (YEAR_TOP - YEAR_BREAK_HIGH) * YEAR_STEP;
  return breakHighRadius + BREAK_GAP + (YEAR_BREAK_LOW - year) * YEAR_STEP;
}

export const SELECTED_PLATE_SCALE = 1.3;
export const HOVERED_PLATE_SCALE = 1.12;

// Keep plate size constant per group so size never encodes age.
export function plateWorldSize(archive: boolean, mobile: boolean): number {
  if (mobile) {
    return archive ? 4.05 : 4.4;
  }
  return archive ? 2.6 : 3.1;
}

export function orbitAngularSpeed(radius: number): number {
  return ORBIT_OMEGA_SCALE * Math.pow(radius, -1.5);
}

export function computeFreeRect(
  viewportWidth: number,
  viewportHeight: number,
  mobile: boolean,
  columnRight: number,
  panelLeft: number,
  headerBottom: number,
  sheetTop: number,
): RectBounds {
  if (mobile) {
    const top = headerBottom + 24;
    return {
      left: 0,
      right: viewportWidth,
      top,
      bottom: Math.max(top + 140, sheetTop),
    };
  }
  return {
    left: columnRight,
    right: Math.max(columnRight + 200, panelLeft),
    top: 0,
    bottom: viewportHeight,
  };
}

export function computeViewOffset(viewportWidth: number, viewportHeight: number, free: RectBounds): { x: number; y: number } {
  return {
    x: viewportWidth / 2 - (free.left + free.right) / 2,
    y: viewportHeight / 2 - (free.top + free.bottom) / 2,
  };
}

export function computeOverviewDistance(
  viewportHeight: number,
  free: RectBounds,
  mobile: boolean,
): { distance: number; polar: number } {
  const freeWidth = Math.max(1, free.right - free.left);
  const freeHeight = Math.max(1, free.bottom - free.top);
  const polar = mobile ? 0.48 : 0.76;
  const maxRadius = radiusOfYear(YEAR_BOTTOM);
  const fitRadius = maxRadius + (mobile ? 1.4 : 2.2);
  const tanHalf = Math.tan((CAMERA_FOV_DEG * Math.PI) / 360);
  const horizontalDistance = (fitRadius * viewportHeight) / (freeWidth * tanHalf);
  const verticalDistance = ((fitRadius * Math.cos(polar) + 2.5) * viewportHeight) / (freeHeight * tanHalf);
  return {
    distance: Math.max(horizontalDistance, verticalDistance) * 1.02,
    polar,
  };
}

export function computeFocusDistance(
  plateHeightWorld: number,
  viewportHeight: number,
  free: RectBounds,
  mobile: boolean,
): number {
  const freeHeight = Math.max(1, free.bottom - free.top);
  const share = mobile ? 0.6 : 0.5;
  const tanHalf = Math.tan((CAMERA_FOV_DEG * Math.PI) / 360);
  return (plateHeightWorld * SELECTED_PLATE_SCALE * viewportHeight) / (2 * share * freeHeight * tanHalf);
}

export function easeInOutCubic(k: number): number {
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

export function seededRandom(initialSeed: number): () => number {
  let seed = initialSeed;
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgbUnit(hex: string): [number, number, number] {
  const value = hex.slice(1);
  return [
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  ];
}
