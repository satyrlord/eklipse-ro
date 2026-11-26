import assert from "node:assert/strict";
import { test } from "vitest";
import { isTextExpanded, nextIndexPosition, releaseSlugFromHash } from "../src/runtime.ts";

test("expanded text detection responds to root size and text spacing overrides", () => {
  assert.equal(isTextExpanded(16, [Number.NaN, 0]), false);
  assert.equal(isTextExpanded(16.5, [0]), true);
  assert.equal(isTextExpanded(24, [0]), true);
  assert.equal(isTextExpanded(16, [1.92]), true);
  assert.equal(isTextExpanded(16, [Number.NaN, Number.NaN, 2.5]), true);
});

test("hash resolution accepts valid release fragments and rejects unknown hashes", () => {
  const valid = new Set(["introspection-i-remastered", "moonstone", "sun-original"]);
  assert.equal(releaseSlugFromHash("#release-moonstone", valid), "moonstone");
  assert.equal(releaseSlugFromHash("release-sun-original", valid), "sun-original");
  assert.equal(releaseSlugFromHash("#moonstone", valid), "moonstone");
  assert.equal(releaseSlugFromHash("#releases", valid), undefined);
  assert.equal(releaseSlugFromHash("", valid), undefined);
});

test("keyboard index stepping handles arrows, Home, End, and bounds", () => {
  assert.equal(nextIndexPosition(0, "ArrowDown", 11), 1);
  assert.equal(nextIndexPosition(0, "ArrowUp", 11), 0);
  assert.equal(nextIndexPosition(10, "ArrowRight", 11), 10);
  assert.equal(nextIndexPosition(5, "ArrowLeft", 11), 4);
  assert.equal(nextIndexPosition(5, "Home", 11), 0);
  assert.equal(nextIndexPosition(5, "End", 11), 10);
  assert.equal(nextIndexPosition(5, "Enter", 11), undefined);
  assert.equal(nextIndexPosition(-1, "ArrowDown", 11), undefined);
});
