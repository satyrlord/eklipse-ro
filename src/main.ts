import "./styles.css";
import { orreryReleases } from "./release-catalog.ts";
import { isTextExpanded, nextIndexPosition, releaseSlugFromHash } from "./runtime.ts";
import { computeFreeRect, DESKTOP_BREAKPOINT, type RectBounds } from "./orrery/layout.ts";
import type { OrrerySceneApi } from "./orrery/scene.ts";

const root = document.documentElement;
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const mobileQuery = window.matchMedia(`(max-width: ${DESKTOP_BREAKPOINT}px)`);
const validSlugs = new Set(orreryReleases.map((release) => release.slug));
const releaseBySlug = new Map(orreryReleases.map((release) => [release.slug, release]));
const defaultSlug = orreryReleases[0]!.slug;

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const labelLayer = document.querySelector<HTMLElement>("#labels")!;
const headerEl = document.querySelector<HTMLElement>(".site-header")!;
const columnEl = document.querySelector<HTMLElement>(".orrery-column")!;
const indexNav = document.querySelector<HTMLElement>("#catalog-index")!;
const releasesPanel = document.querySelector<HTMLElement>("#releases")!;
const wordmarkEl = document.querySelector<HTMLElement>(".wordmark")!;
const summaryEl = document.querySelector<HTMLElement>(".project-summary")!;
const legendEl = document.querySelector<HTMLElement>("#legend")!;
const hintEl = document.querySelector<HTMLElement>("#orrery-hint")!;
const statusEl = document.querySelector<HTMLElement>("#orrery-status")!;

const indexLinks = [...document.querySelectorAll<HTMLAnchorElement>(".index-link")];
const releaseCards = [...document.querySelectorAll<HTMLElement>(".release-card")];
const indexLinkBySlug = new Map(indexLinks.map((link) => [link.dataset.release!, link]));

const isTouchInput = window.matchMedia("(hover: none)").matches;

function supportsWebGL(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2");
    if (!gl) {
      return false;
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function needsFlowingText(): boolean {
  const rootStyle = getComputedStyle(root);
  const wordmarkStyle = getComputedStyle(wordmarkEl);
  const summaryStyle = getComputedStyle(summaryEl);
  return isTextExpanded(Number.parseFloat(rootStyle.fontSize), [
    Number.parseFloat(rootStyle.letterSpacing),
    Number.parseFloat(rootStyle.wordSpacing),
    Number.parseFloat(wordmarkStyle.letterSpacing),
    Number.parseFloat(wordmarkStyle.wordSpacing),
    Number.parseFloat(summaryStyle.letterSpacing),
    Number.parseFloat(summaryStyle.wordSpacing),
  ]);
}

function syncMobileLegendTop(): void {
  if (mobileQuery.matches && root.classList.contains("orrery-on")) {
    const headerBottom = headerEl.getBoundingClientRect().bottom;
    legendEl.style.top = `${Math.ceil(headerBottom) + 6}px`;
  } else {
    legendEl.style.removeProperty("top");
  }
}

function measureFreeRect(): RectBounds {
  const W = window.innerWidth;
  const H = window.innerHeight;
  if (mobileQuery.matches) {
    const headerBottom = headerEl.getBoundingClientRect().bottom;
    const sheetTop = releasesPanel.getBoundingClientRect().top;
    return computeFreeRect(W, H, true, 0, W, headerBottom, sheetTop);
  }
  const columnRight = columnEl.getBoundingClientRect().right;
  const panelLeft = releasesPanel.getBoundingClientRect().left;
  return computeFreeRect(W, H, false, columnRight, panelLeft, 0, H);
}

let hasWebGL = supportsWebGL();
const hashInitialSlug = releaseSlugFromHash(window.location.hash, validSlugs);

const state: {
  selected: string;
  focused: string | null;
  sheetExpanded: boolean;
} = {
  selected: hashInitialSlug ?? defaultSlug,
  focused: hashInitialSlug ?? null,
  sheetExpanded: false,
};

let sceneApi: OrrerySceneApi | null = null;
let mountGeneration = 0;

// Retire the overview hint after the visitor selects one cover.
let hintRetired = false;

function syncOrreryHint(): void {
  let text = "";
  if (state.focused) {
    text = isTouchInput ? "" : "Esc to return";
  } else if (!hintRetired) {
    text = isTouchInput ? "Drag to orbit · tap a cover or title" : "Drag to orbit · click a cover or title";
  }
  hintEl.classList.toggle("is-quiet", text === "");
  if (text) {
    hintEl.textContent = text;
    legendEl.removeAttribute("aria-hidden");
  } else {
    legendEl.setAttribute("aria-hidden", "true");
  }
}

syncOrreryHint();

const playerFrames = [...document.querySelectorAll<HTMLIFrameElement>(".bandcamp-player")];
const playerSources = new Map(playerFrames.map((frame) => [frame, frame.getAttribute("src") ?? ""]));
let playerTimer = 0;

function cancelPendingPlayer(): void {
  if (playerTimer) {
    window.clearTimeout(playerTimer);
    playerTimer = 0;
  }
}

function activateFrame(frame: HTMLIFrameElement): void {
  const src = playerSources.get(frame);
  if (src && frame.getAttribute("src") !== src) {
    frame.setAttribute("src", src);
  }
}

function syncOrreryPlayers(deferActive = false): void {
  cancelPendingPlayer();
  for (const card of releaseCards) {
    const frame = card.querySelector<HTMLIFrameElement>(".bandcamp-player");
    if (!frame) {
      continue;
    }
    if (card.dataset.release !== state.selected) {
      frame.removeAttribute("src");
    } else if (!deferActive) {
      activateFrame(frame);
    }
  }
  if (deferActive) {
    const activeFrame = releaseCards
      .find((card) => card.dataset.release === state.selected)
      ?.querySelector<HTMLIFrameElement>(".bandcamp-player");
    if (activeFrame) {
      playerTimer = window.setTimeout(() => {
        playerTimer = 0;
        if (root.classList.contains("orrery-on")) {
          activateFrame(activeFrame);
        }
      }, 250);
    }
  }
}

function restoreAllPlayers(): void {
  cancelPendingPlayer();
  for (const frame of playerFrames) {
    activateFrame(frame);
  }
}

function syncSheetControls(): void {
  releasesPanel.classList.toggle("is-sheet-expanded", state.sheetExpanded);
  const mobileOrrery = mobileQuery.matches && root.classList.contains("orrery-on");
  for (const card of releaseCards) {
    const toggle = card.querySelector<HTMLButtonElement>(".sheet-toggle");
    if (!toggle) {
      continue;
    }
    if (!mobileOrrery) {
      toggle.hidden = true;
      continue;
    }
    toggle.hidden = false;
    toggle.setAttribute("aria-expanded", String(state.sheetExpanded));
    toggle.textContent = state.sheetExpanded ? "Hide" : "Listen";
    toggle.setAttribute("aria-label", state.sheetExpanded ? "Hide release details" : "Listen and release details");
  }
}

function syncBaseDocumentView(): void {
  root.classList.remove("orrery-on", "orrery-focused", "orrery-drawn");
  legendEl.style.removeProperty("top");
  legendEl.setAttribute("aria-hidden", "true");
  releasesPanel.classList.remove("is-sheet-expanded");
  for (const card of releaseCards) {
    card.hidden = false;
    card.querySelector<HTMLButtonElement>(".panel-back")!.hidden = true;
    const toggle = card.querySelector<HTMLButtonElement>(".sheet-toggle");
    if (toggle) {
      toggle.hidden = true;
    }
  }
  for (const link of indexLinks) {
    link.removeAttribute("aria-current");
  }
}

function syncOrreryPanelView(): void {
  root.classList.toggle("orrery-focused", Boolean(state.focused));
  for (const card of releaseCards) {
    const slug = card.dataset.release;
    const active = slug === state.selected;
    card.hidden = !active;
    card.querySelector<HTMLButtonElement>(".panel-back")!.hidden = !active || !state.focused;
  }
  for (const link of indexLinks) {
    if (link.dataset.release === state.selected) {
      link.setAttribute("aria-current", "true");
    } else {
      link.removeAttribute("aria-current");
    }
  }
  syncOrreryHint();
  syncSheetControls();
  syncMobileLegendTop();
}

function updateUrlHash(slug: string | null): void {
  const targetHash = slug ? `#release-${slug}` : "";
  if (window.location.hash !== targetHash) {
    const nextUrl = `${window.location.pathname}${window.location.search}${targetHash}`;
    window.history.replaceState(null, "", nextUrl);
  }
}

function announceStatus(message: string): void {
  statusEl.textContent = message;
}

// Arrow-key steps update the panel at once. The camera flight and the status announcement wait until the steps settle.
const KEYBOARD_SETTLE_MS = 250;
let keyboardSettleTimer = 0;

function cancelKeyboardSettle(): void {
  window.clearTimeout(keyboardSettleTimer);
  keyboardSettleTimer = 0;
}

function selectRelease(slug: string, updateHash = true, deferPlayer = false, settleFromKeyboard = false): void {
  cancelKeyboardSettle();
  hintRetired = true;
  state.selected = slug;
  state.focused = slug;
  syncOrreryPanelView();
  syncOrreryPlayers(deferPlayer);

  const release = releaseBySlug.get(slug)!;
  const settle = () => {
    announceStatus(`Selected ${release.title}, ${release.dateLabel}.`);
    sceneApi?.focus(slug);
  };

  if (mobileQuery.matches) {
    indexLinkBySlug.get(slug)!.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: reducedMotionQuery.matches ? "auto" : "smooth",
    });
  }

  if (updateHash) {
    updateUrlHash(state.focused);
  }

  sceneApi?.setSelected(slug);
  if (settleFromKeyboard) {
    keyboardSettleTimer = window.setTimeout(() => {
      keyboardSettleTimer = 0;
      settle();
    }, KEYBOARD_SETTLE_MS);
  } else {
    settle();
  }
}

function unfocusRelease(): void {
  cancelKeyboardSettle();
  if (!state.focused) {
    return;
  }
  const restoreFromBack =
    document.activeElement instanceof HTMLElement && document.activeElement.classList.contains("panel-back");
  state.focused = null;
  syncOrreryPanelView();
  announceStatus("Returned to full catalog overview.");
  updateUrlHash(null);
  sceneApi?.unfocus();
  if (restoreFromBack) {
    indexLinkBySlug.get(state.selected)!.focus();
  }
}

async function mountScene(): Promise<void> {
  const generation = ++mountGeneration;
  try {
    const { createOrreryScene } = await import("./orrery/scene.ts");
    if (generation !== mountGeneration || !root.classList.contains("orrery-on")) {
      return;
    }
    const created = createOrreryScene({
      canvas,
      labelLayer,
      panelElement: releasesPanel,
      releases: orreryReleases,
      initialSelected: state.selected,
      initialFocus: state.focused,
      getFreeRect: measureFreeRect,
      isMobile: () => mobileQuery.matches,
      reducedMotionQuery,
      onSelect: (slug) => selectRelease(slug),
      onUnfocus: () => unfocusRelease(),
      onContextLost: () => {
        hasWebGL = false;
        disableOrrery();
      },
    });
    if (generation !== mountGeneration || !root.classList.contains("orrery-on")) {
      created.dispose();
      return;
    }
    sceneApi = created;
    // The scene draws its first frame before it returns. The static backdrop can go now.
    root.classList.add("orrery-drawn");
  } catch {
    if (generation === mountGeneration) {
      hasWebGL = false;
      disableOrrery();
    }
  }
}

function disableOrrery(): void {
  cancelKeyboardSettle();
  mountGeneration += 1;
  sceneApi?.dispose();
  sceneApi = null;
  restoreAllPlayers();
  syncBaseDocumentView();
}

function enableOrrery(): void {
  const currentHashSlug = releaseSlugFromHash(window.location.hash, validSlugs);
  if (currentHashSlug) {
    state.selected = currentHashSlug;
    state.focused = currentHashSlug;
  } else if (window.location.hash === "" || window.location.hash === "#releases") {
    state.focused = null;
  }
  root.classList.remove("orrery-drawn");
  root.classList.add("orrery-on");
  syncOrreryPanelView();
  syncOrreryPlayers(false);
  if (mobileQuery.matches) {
    if (state.focused) {
      indexLinkBySlug.get(state.selected)!.scrollIntoView({
        inline: "center",
        block: "nearest",
        behavior: "auto",
      });
    } else {
      indexNav.scrollLeft = 0;
    }
  }
  void mountScene();
}

function syncTextMode(): void {
  const expanded = needsFlowingText();
  root.classList.toggle("text-expanded", expanded);
  if (expanded) {
    disableOrrery();
    return;
  }
  if (hasWebGL && !root.classList.contains("orrery-on")) {
    enableOrrery();
    return;
  }
  if (root.classList.contains("orrery-on")) {
    syncSheetControls();
    syncMobileLegendTop();
    sceneApi?.relayout();
  }
}

// Synchronous initialization prevents inactive lazy Bandcamp players from loading in Orrery mode
const initiallyExpanded = needsFlowingText();
root.classList.toggle("text-expanded", initiallyExpanded);
if (hasWebGL && !initiallyExpanded) {
  enableOrrery();
} else {
  syncBaseDocumentView();
}
root.classList.add("js-ready");

for (const link of indexLinks) {
  link.addEventListener("click", (event) => {
    if (!root.classList.contains("orrery-on")) {
      return;
    }
    event.preventDefault();
    selectRelease(link.dataset.release!);
  });
  // Hover and keyboard focus show the plate of the link in the orbit without a camera flight
  const showPreview = () => sceneApi?.preview(link.dataset.release!);
  const clearPreview = () => sceneApi?.preview(null);
  link.addEventListener("pointerenter", showPreview);
  link.addEventListener("pointerleave", clearPreview);
  link.addEventListener("focus", showPreview);
  link.addEventListener("blur", clearPreview);
}

indexNav.addEventListener("keydown", (event) => {
  if (!root.classList.contains("orrery-on")) {
    return;
  }
  const activeLink = document.activeElement instanceof HTMLAnchorElement ? document.activeElement : null;
  const currentIndex = activeLink ? indexLinks.indexOf(activeLink) : -1;
  const nextIndex = nextIndexPosition(currentIndex, event.key, indexLinks.length);
  if (nextIndex === undefined) {
    return;
  }
  event.preventDefault();
  const nextLink = indexLinks[nextIndex]!;
  const nextSlug = nextLink.dataset.release!;
  nextLink.focus();
  if (nextSlug !== state.selected || nextSlug !== state.focused) {
    selectRelease(nextSlug, true, true, true);
  }
});

for (const card of releaseCards) {
  const relationLink = card.querySelector<HTMLAnchorElement>(".release-relation");
  relationLink?.addEventListener("click", (event) => {
    if (!root.classList.contains("orrery-on")) {
      return;
    }
    event.preventDefault();
    const targetSlug = relationLink.dataset.releaseTarget!;
    const restoreCardFocus = releasesPanel.contains(document.activeElement);
    selectRelease(targetSlug);
    if (restoreCardFocus) {
      document.querySelector<HTMLElement>(`#release-${targetSlug} .release-cover-link`)?.focus({ preventScroll: true });
    }
  });

  const backBtn = card.querySelector<HTMLButtonElement>(".panel-back")!;
  backBtn.addEventListener("click", () => {
    unfocusRelease();
    indexLinkBySlug.get(state.selected)!.focus();
  });

  const toggleBtn = card.querySelector<HTMLButtonElement>(".sheet-toggle");
  toggleBtn?.addEventListener("click", () => {
    state.sheetExpanded = !state.sheetExpanded;
    syncSheetControls();
    sceneApi?.relayout();
  });
}

document.querySelector<HTMLAnchorElement>(".skip-link")?.addEventListener("click", (event) => {
  if (!root.classList.contains("orrery-on")) {
    return;
  }
  event.preventDefault();
  releasesPanel.focus();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && root.classList.contains("orrery-on") && state.focused) {
    const returnFocus = document.activeElement === document.body || releasesPanel.contains(document.activeElement);
    unfocusRelease();
    if (returnFocus) {
      indexLinkBySlug.get(state.selected)!.focus();
    }
  }
});

window.addEventListener("hashchange", () => {
  if (!root.classList.contains("orrery-on")) {
    return;
  }
  const slug = releaseSlugFromHash(window.location.hash, validSlugs);
  if (slug) {
    selectRelease(slug, false);
  } else if (window.location.hash === "" || window.location.hash === "#releases") {
    unfocusRelease();
  }
});

window.addEventListener("resize", syncTextMode, { passive: true });
mobileQuery.addEventListener("change", () => {
  if (root.classList.contains("orrery-on")) {
    syncMobileLegendTop();
    syncSheetControls();
  }
});
void document.fonts.ready.then(syncTextMode);

const textObserver = new ResizeObserver(syncTextMode);
textObserver.observe(wordmarkEl);
textObserver.observe(summaryEl);

// A short viewport can clip the end of the index. The class shows a bottom fade until the visitor scrolls to the end.
function syncIndexOverflow(): void {
  indexNav.classList.toggle("has-more-below", indexNav.scrollTop + indexNav.clientHeight < indexNav.scrollHeight - 2);
}
indexNav.addEventListener("scroll", syncIndexOverflow, { passive: true });
const indexOverflowObserver = new ResizeObserver(syncIndexOverflow);
// The nav box and its groups change size independently (viewport resize, font load, and mode changes)
for (const node of [indexNav, ...indexNav.children]) {
  indexOverflowObserver.observe(node);
}
syncIndexOverflow();
