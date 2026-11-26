import "./styles.css";
import "./release-catalog.css";
import { orreryReleases } from "./release-catalog.ts";
import { isTextExpanded, nextIndexPosition, releaseSlugFromHash } from "./runtime.ts";
import { computeFreeRect, DESKTOP_BREAKPOINT, type RectBounds } from "./orrery/layout.ts";
import type { OrrerySceneApi } from "./orrery/scene.ts";

const root = document.documentElement;
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const mobileQuery = window.matchMedia(`(max-width: ${DESKTOP_BREAKPOINT}px)`);
const validSlugs = new Set(orreryReleases.map((release) => release.slug));
const defaultSlug = orreryReleases[0]!.slug;

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const labelLayer = document.querySelector<HTMLElement>("#labels")!;
const headerEl = document.querySelector<HTMLElement>(".site-header")!;
const columnEl = document.querySelector<HTMLElement>(".orrery-column")!;
const indexNav = document.querySelector<HTMLElement>("#catalog-index")!;
const releasesPanel = document.querySelector<HTMLElement>("#releases")!;
const wordmarkEl = document.querySelector<HTMLElement>(".wordmark")!;
const summaryEl = document.querySelector<HTMLElement>(".project-summary")!;
const hintEl = document.querySelector<HTMLElement>("#orrery-hint")!;

const indexLinks = [...document.querySelectorAll<HTMLAnchorElement>(".index-link")];
const releaseCards = [...document.querySelectorAll<HTMLElement>(".release-card")];
const indexLinkBySlug = new Map(indexLinks.map((link) => [link.dataset.release!, link]));

if (window.matchMedia("(hover: none)").matches) {
  hintEl.textContent = "Drag to orbit. Tap a cover.";
}

function supportsWebGL(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) {
      return false;
    }
    (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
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

function syncSheetControls(): void {
  releasesPanel.classList.toggle("is-sheet-expanded", state.sheetExpanded);
  for (const card of releaseCards) {
    const toggle = card.querySelector<HTMLButtonElement>(".sheet-toggle")!;
    toggle.hidden = false;
    toggle.setAttribute("aria-expanded", String(state.sheetExpanded));
    toggle.textContent = state.sheetExpanded ? "Hide details" : "Details";
  }
}

function syncBaseDocumentView(): void {
  root.classList.remove("orrery-on");
  releasesPanel.classList.remove("is-sheet-expanded");
  for (const card of releaseCards) {
    card.hidden = false;
    card.querySelector<HTMLButtonElement>(".panel-back")!.hidden = true;
    card.querySelector<HTMLButtonElement>(".sheet-toggle")!.hidden = true;
  }
  for (const link of indexLinks) {
    link.removeAttribute("aria-current");
  }
}

function syncOrreryPanelView(): void {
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
  syncSheetControls();
}

function updateUrlHash(slug: string | null): void {
  const targetHash = slug ? `#release-${slug}` : "";
  if (window.location.hash !== targetHash) {
    const nextUrl = `${window.location.pathname}${window.location.search}${targetHash}`;
    window.history.replaceState(null, "", nextUrl);
  }
}

function selectRelease(slug: string, updateHash = true): void {
  state.selected = slug;
  state.focused = slug;
  syncOrreryPanelView();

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
  sceneApi?.focus(slug);
}

function unfocusRelease(): void {
  if (!state.focused) {
    return;
  }
  state.focused = null;
  syncOrreryPanelView();
  updateUrlHash(null);
  sceneApi?.unfocus();
}

async function mountScene(): Promise<void> {
  const generation = ++mountGeneration;
  try {
    const { createOrreryScene } = await import("./orrery/scene.ts");
    if (generation !== mountGeneration || !root.classList.contains("orrery-on")) {
      return;
    }
    sceneApi = createOrreryScene({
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
      onContextLost: () => {
        hasWebGL = false;
        disableOrrery();
      },
    });
  } catch {
    if (generation === mountGeneration) {
      disableOrrery();
    }
  }
}

function disableOrrery(): void {
  mountGeneration += 1;
  sceneApi?.dispose();
  sceneApi = null;
  syncBaseDocumentView();
}

function enableOrrery(): void {
  root.classList.add("orrery-on");
  syncOrreryPanelView();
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
  nextLink.focus();
  selectRelease(nextLink.dataset.release!);
});

for (const card of releaseCards) {
  const relationLink = card.querySelector<HTMLAnchorElement>(".release-relation");
  relationLink?.addEventListener("click", (event) => {
    if (!root.classList.contains("orrery-on")) {
      return;
    }
    event.preventDefault();
    selectRelease(relationLink.dataset.releaseTarget!);
  });

  const backBtn = card.querySelector<HTMLButtonElement>(".panel-back")!;
  backBtn.addEventListener("click", () => {
    unfocusRelease();
    indexLinkBySlug.get(state.selected)!.focus();
  });

  const toggleBtn = card.querySelector<HTMLButtonElement>(".sheet-toggle")!;
  toggleBtn.addEventListener("click", () => {
    state.sheetExpanded = !state.sheetExpanded;
    syncSheetControls();
    sceneApi?.relayout();
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && root.classList.contains("orrery-on") && state.focused) {
    unfocusRelease();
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
void document.fonts.ready.then(syncTextMode);

const textObserver = new ResizeObserver(syncTextMode);
textObserver.observe(wordmarkEl);
textObserver.observe(summaryEl);
