export function isTextExpanded(rootFontSize: number, spacings: readonly number[]): boolean {
  return rootFontSize > 16 || spacings.some((value) => Number.isFinite(value) && value > 0);
}

export function releaseSlugFromHash(hash: string, validSlugs: ReadonlySet<string>): string | undefined {
  const trimmed = hash.startsWith("#") ? hash.slice(1) : hash;
  const slug = trimmed.startsWith("release-") ? trimmed.slice("release-".length) : trimmed;
  return slug && validSlugs.has(slug) ? slug : undefined;
}

export function nextIndexPosition(currentIndex: number, key: string, count: number): number | undefined {
  if (count <= 0 || currentIndex < 0 || currentIndex >= count) {
    return undefined;
  }
  if (key === "ArrowDown" || key === "ArrowRight") {
    return Math.min(count - 1, currentIndex + 1);
  }
  if (key === "ArrowUp" || key === "ArrowLeft") {
    return Math.max(0, currentIndex - 1);
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return count - 1;
  }
  return undefined;
}
