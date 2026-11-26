import type { OrreryRelease } from "../../src/release-catalog.ts";
import {
  CAMERA_FOV_DEG,
  SELECTED_PLATE_SCALE,
  type RectBounds,
  computeOverviewDistance,
  plateWorldSize,
  radiusOfYear,
  yearValue,
} from "../../src/orrery/layout.ts";

export interface OverviewCoverMetric {
  slug: string;
  widthPx: number;
  worstOrbitWidthPx: number;
  leftPx: number;
  rightPx: number;
  topPx: number;
  bottomPx: number;
  orbitRadiusPx: number;
}

function projectScreenWidthPx(
  worldSize: number,
  depth: number,
  viewportHeight: number,
  fovDeg = CAMERA_FOV_DEG,
): number {
  const tanHalf = Math.tan((fovDeg * Math.PI) / 360);
  return (worldSize * viewportHeight) / (2 * depth * tanHalf);
}

export function computeOverviewCoverMetrics(
  releases: readonly OrreryRelease[],
  _viewportWidth: number,
  viewportHeight: number,
  free: RectBounds,
  mobile: boolean,
  azimuth = -0.2,
  selectedSlug?: string,
  fovDeg = CAMERA_FOV_DEG,
): OverviewCoverMetric[] {
  const { distance, polar } = computeOverviewDistance(viewportHeight, free, mobile);
  const camX = distance * Math.sin(polar) * Math.sin(azimuth);
  const camY = distance * Math.cos(polar);
  const camZ = distance * Math.sin(polar) * Math.cos(azimuth);
  const camLen = Math.hypot(camX, camY, camZ);
  const fwdX = -camX / camLen;
  const fwdY = -camY / camLen;
  const fwdZ = -camZ / camLen;
  const rightLen = Math.hypot(-fwdZ, fwdX);
  const rightX = -fwdZ / rightLen;
  const rightZ = fwdX / rightLen;
  const upX = -rightZ * fwdY;
  const upY = rightZ * fwdX - rightX * fwdZ;
  const upZ = rightX * fwdY;
  const centerX = (free.left + free.right) / 2;
  const centerY = (free.top + free.bottom) / 2;

  return releases.map((release) => {
    const radius = radiusOfYear(yearValue(release));
    const angle = (release.startAngle * Math.PI) / 180;
    const posX = Math.cos(angle) * radius;
    const posZ = Math.sin(angle) * radius;
    const dx = posX - camX;
    const dy = -camY;
    const dz = posZ - camZ;
    const depth = dx * fwdX + dy * fwdY + dz * fwdZ;
    const xCam = dx * rightX + dz * rightZ;
    const yCam = dx * upX + dy * upY + dz * upZ;
    const baseSize = plateWorldSize(release.kind === "archive", mobile);
    const scale = release.slug === selectedSlug ? SELECTED_PLATE_SCALE : 1;
    const widthWorld = baseSize * scale;
    const aspect = release.coverHeight / release.coverWidth;
    const widthPx = projectScreenWidthPx(widthWorld, depth, viewportHeight, fovDeg);
    const heightPx = widthPx * aspect;
    const screenX = centerX + projectScreenWidthPx(xCam, depth, viewportHeight, fovDeg);
    const screenY = centerY - projectScreenWidthPx(yCam, depth, viewportHeight, fovDeg);
    const worstDepth = distance + radius * Math.sin(polar);

    return {
      slug: release.slug,
      widthPx,
      worstOrbitWidthPx: projectScreenWidthPx(baseSize, worstDepth, viewportHeight, fovDeg),
      leftPx: screenX - widthPx / 2,
      rightPx: screenX + widthPx / 2,
      topPx: screenY - heightPx / 2,
      bottomPx: screenY + heightPx / 2,
      orbitRadiusPx: projectScreenWidthPx(radius, distance, viewportHeight, fovDeg),
    };
  });
}
