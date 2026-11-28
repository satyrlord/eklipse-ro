---
name: "eklipse Orrery"
description:
  "An interactive WebGL orbital catalog and progressive base document for the eklipse catalog."
colors:
  void: "#080706"
  soot: "#12100d"
  bone: "#ead9b8"
  bone-bright: "#f8ead0"
  ember: "#ff6748"
  ember-deep: "#a93225"
  gold: "#e6b85e"
  core: "#000000"
  disk-hot: "#fff2dc"
  rule: "rgb(234 217 184 / 0.24)"
  panel: "rgb(11 10 8 / 0.96)"
  card: "rgb(11 10 8 / 0.9)"
  scrim: "rgb(8 7 6 / 0.84)"
  muted: "rgb(234 217 184 / 0.74)"
  faint: "rgb(234 217 184 / 0.6)"
  hover-tint: "rgb(234 217 184 / 0.05)"
  orbit-faint: "rgb(234 217 184 / 0.14)"
typography:
  title:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.25rem, 1.9vw, 1.75rem)"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  edition:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "0"
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "normal"
  ui:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0"
  meta:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0.01em"
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.08em"
  error-display:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 6.5vw, 3.75rem)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.03em"
rounded:
  sharp: "0"
  orbital: "50%"
spacing:
  gutter: "28px"
  index-width: "252px"
  panel-width: "372px"
  mobile-strip-height: "64px"
components:
  primary-action:
    backgroundColor: "{colors.ember}"
    textColor: "{colors.void}"
    typography: "{typography.ui}"
    rounded: "{rounded.sharp}"
    minHeight: "3.25rem"
    padding: "0.75rem 1.1rem"
  index-link:
    textColor: "{colors.bone}"
    rounded: "{rounded.sharp}"
    minHeight: "44px"
  release-panel:
    backgroundColor: "{colors.panel}"
    borderColor: "{colors.rule}"
    textColor: "{colors.bone}"
    rounded: "{rounded.sharp}"
  bandcamp-player:
    backgroundColor: "{colors.void}"
    rounded: "{rounded.sharp}"
    height: "120px"
    maxWidth: "700px"
    width: "100%"
---

## Overview

### Design direction: "eklipse Orrery"

eklipse Orrery arranges the eleven official releases around a central WebGL
black hole. Release year determines orbit radius along a broken radial axis.
The left column holds the official logo, summary, Bandcamp project link, and
catalog index.
The right panel presents the selected release, its paired relation link, its
lazy Bandcamp player, and the direct Bandcamp action link.

When WebGL is unavailable, script execution fails, or text expands above 16px,
the site stays in the flowing base document with a self-hosted static vector
black hole behind the catalog.

## Colors

The palette uses near-black space surfaces with warm bone typography and ember
outbound emphasis. Album covers carry the per-release color. The site defines
no separate per-release accent colors.

### Primary

- **Event Ember** (`#ff6748`): Use for the primary Bandcamp action button, active
  index underline, selected orbit ring, selected plate frame, and tethers.
- **Deep Ember** (`#a93225`): Use in the coolest and most redshifted gas of the
  accretion disk shader.

### Secondary

- **Gold** (`#e6b85e`): Use in the hot inner accretion disk and the photon
  ring.

### Neutral

- **Void** (`#080706`): Use for the WebGL clear color, page base, mobile index
  strip, player backing, and dark focus contrast ring.
- **Soot** (`#12100d`): Use for base card backing and cover frame backing.
- **Panel** (`rgb(11 10 8 / 0.96)`): Use for the floating release panel and
  collapsible mobile sheet.
- **Bone** (`#ead9b8`): Use for body text, star particles, and orbit lines.
- **Bright Bone** (`#f8ead0`): Use for active titles, primary controls, primary
  hover surface, and global focus outlines.
- **Muted / Faint** (`rgb(234 217 184 / 0.74)` and `0.6`): Use for secondary
  metadata and year labels.
- **Rule** (`rgb(234 217 184 / 0.24)`): Use for panel borders and index
  dividers.

### Color Rules

**The Ember Action Rule.** Ember identifies outbound Bandcamp actions, active
selection, and original-to-remaster tethers.

**The Sharp Panel Rule.** Floating panels, index rows, players, and buttons
keep zero border radius. Only black-hole geometry and orbits are circular.

## Typography

The site uses one self-hosted sans-serif family, `Inter`, with optical sizing
enabled (`font-optical-sizing: auto`) and the `cv05` lowercase `l` tail
feature. The site uses no serif fonts.

- **Brand Mark:** `public/assets/eklipse-logo.png`, a transparent cutout of the
  official color logo, identifies the project in the header, footer, and error
  page.
- **Release Titles:** `Inter` 600 at `clamp(1.25rem, 1.9vw, 1.75rem)` with
  `1.15` line height and `-0.025em` tracking.
- **Edition Subtitles:** `Inter` 400 italic at `0.875rem` in the release panel
  and `0.75rem` in the catalog index.
- **Body and UI Controls:** `Inter` 400 at `1rem` (`1.6` line height) for base
  descriptions. `Inter` 400–600 at `0.875rem` for summaries, index titles,
  Bandcamp actions, and text links.
- **Metadata and Group Headings:** `Inter` 500 at `0.75rem` for dates, years,
  hover labels, and hints. `Inter` 600 uppercase (`0.08em` tracking) applies
  only to the two catalog group headings (`Releases` and `Original versions`).

`public/assets/fonts.css` owns the self-hosted `Inter` WOFF2 files for the main
page and the error page.

### Typography Rules

- Panel and base-document release titles wrap naturally using
  `text-wrap: balance`. They do not shrink onto one forced row.
- Text links and buttons keep normal case so `eklipse` stays lowercase in
  `eklipse on Bandcamp` and `Return to eklipse`.
- Every functional label size stays at or above `0.75rem` (`12px`).
- Release dates and index or hover years use `font-variant-numeric: tabular-nums`.

## Layout and Orrery Components

### Black Hole and Star Field

The black hole is a non-rotating (Schwarzschild) black hole. One Schwarzschild
radius is `0.38` world units, and `src/orrery/layout.ts` sets all black-hole
sizes from it.

- A fragment shader on a lensing sphere (`radius = 5.6`) traces one light ray
  for each pixel. Each ray bends along a Schwarzschild null geodesic.
- The rays make the dark shadow (radius `2.598` Schwarzschild radii) and a thin
  photon ring at its edge. They also show the lensed image of the far disk, which
  bends over and under the shadow.
- The shader filters detail that is smaller than one pixel. The shader draws
  the photon ring as a smooth line with pixel coverage. Near the shadow edge,
  the shader traces five rays for each pixel. Disk streaks that are finer than
  one pixel fade to their mean brightness. This prevents speckles and moire.
- Loop counts are uniforms, and loop-invoked shading helpers keep one call site
  inside their loops. The Direct3D compiler inlines calls and unrolls constant
  loops, so this keeps the compile time short.
- Load order: the catalog text paints first, above the static vector backdrop.
  The backdrop stays visible while the scene code loads. When the canvas draws
  its first frame, the root gets the `orrery-drawn` class and the backdrop goes
  away. The first frame shows the plates, the orbits, and a stand-in black
  hole: the dark shadow with a soft gold and ember glow.
- Background shader compile: the ray-tracer shader compiles in the background
  without blocking the page. When it is ready, the ray-traced black hole fades
  in over `600ms` and the stand-in goes away. The canvas `data-black-hole`
  attribute shows the state: `placeholder`, `fading`, or `live`.
- A thin accretion disk extends from the innermost stable circular orbit
  (`3` Schwarzschild radii) to `3.9` world units. The disk light follows the
  thin-disk temperature profile.
- Gravitational redshift and Doppler beaming make the approaching side of the
  disk brighter and hotter. The receding side is dimmer and redder.
- Keplerian shear pulls the disk gas into trailing spiral streaks. The disk
  turns in the same direction as the plates.
- An opaque black sphere with the shadow radius hides the far halves of the
  orbit lines.
- A seeded 1800-star sphere draws before the black hole. The disk gas covers the
  stars behind it.

### Cover Plates and Orbits

Each of the eleven releases orbits in the `y = 0` plane at Keplerian angular
speed `0.15 * radius^-1.5`. This slow speed keeps neighboring plates separated,
and each plate uses a 768px cover texture from `public/assets/covers/orbit/`. A
billboarded vertex shader pulls each plate toward the camera in depth only.
Orbit rings and tethers pass behind plates without changing projected plate
size. Current editions use solid `Bone` orbits. Archive originals use dashed
`Bone` orbits.

Plate size stays constant per group and never encodes age. Current editions are
one step larger than archive originals, and the selected plate scales by 1.3.
Plates stay at least 48px wide on a `1440x900` desktop viewport and at least
44px wide on a `390x844` mobile viewport. In focus, other plates fade to
translucent and the focused plate draws last so no neighbor occludes it.

### Orbit Radii

Orbit radius follows release date on a broken radial scale (`radiusOfYear` in
`src/orrery/layout.ts`). The scale compresses the empty 2012–2019 years so
newer releases sit closer to the black hole. The scale is atmosphere, not a
chart: no axis, tick, year label, or legend explains it. The catalog index
carries the chronology. All eleven orbits fit inside the free desktop viewport
area between the left index and right panel.

### Tethers

Three curved ember lines connect the three verified pairs:
`Introspection I (original version)` to `Introspection I (remastered edition)`,
`Moon (original version)` to `Moonstone`, and `Sun (original version)` to
`Sunfire`. Each tether end starts behind its plate.

### Catalog Index

The catalog index `<nav>` uses real fragment links (`href="#release-<slug>"`)
grouped under `Releases` and `Original versions`. Archive rows omit the
`(original version)` suffix because their group heading already says it. On
desktop in Orrery mode it sits in the fixed left column. On desktop viewports
`840px` high or less, rows use a `32px` minimum height in place of `44px` so
all eleven rows stay visible. Below `620px` high, the project summary is hidden.
If rows still overflow, a bottom fade shows until the visitor scrolls to the
end. At `760px` and below it forms a fixed `64px` horizontal scroll strip along
the bottom edge. Strip items omit the edition line because the cover, year, and
group heading identify each item. The header holds the `eklipse on Bandcamp`
project link so the index contains only release links.

Each row starts with a square thumbnail of its own cover from
`public/assets/covers/index/`. Each thumbnail is a 64px derivative of the
official cover. The thumbnail is a small copy of the orbit plate. It has the
`Rule` frame, archive rows are desaturated, and the selected row has the
`Event Ember` frame and title underline. Hover or keyboard focus on a row shows
the hover label of its plate in the orbit without a camera flight.

### Release Panel and Collapsible Mobile Sheet

In Orrery mode, only the active `<article>` is visible inside the release panel.
All inactive articles receive the `hidden` attribute so inactive lazy Bandcamp
players do not load.

At `760px` and below, the release panel becomes a collapsible bottom sheet
above the horizontal index strip. For current releases, the collapsed sheet
shows the cover link, metadata, title, `Listen` toggle button (minimum `44px`
target), and the primary Bandcamp action link. Expanding it reveals the
description, relation link, and Bandcamp player. For archive originals, the
single relation link stays visible inline without a toggle button. The Bandcamp
primary action remains the strongest control in the panel.

### Interaction Hint

A single unboxed hint, `Drag to orbit · click a cover or title` (`tap` on
touch), sits centered along the bottom edge on desktop and under the header on
phones. In focus it reads `Esc to return` on desktop and stays hidden on
touch, where the panel's back button is visible. Once the visitor has selected
a cover, the overview hint fades out for the rest of the visit. The only
on-canvas label is the hover label (year and title) for the plate under the
pointer.

### Base Document Fallback

When JavaScript is off, WebGL is unavailable, or `.text-expanded` is active,
all eleven `<article>` blocks stay visible in normal scroll flow above a quiet
static vector black hole (`.space-backdrop`), with `Introspection I
(remastered edition)` visible in the first viewport and a visible site footer.
The same backdrop also shows in Orrery mode until the canvas draws its first
frame.

## Interaction and Motion

- **Overview and Focus Poses:** Camera fitting computes the exact view offset
  around `freeRect` (the unobstructed viewport center) and frames either all
  orbits in overview or one centered cover plate in focus.
- **Flights and Picking:** Selecting a release from the index, a plate click
  (pointer travel `<= 6px`), a relation link, or a deep hash `#release-<slug>`
  pauses that plate and smoothly flies the camera to its focus pose. Pressing
  `Escape` or activating `All releases` returns to the overview pose.
- **Keyboard Control:** Arrow keys, `Home`, and `End` move focus and selection
  through the index links.
- **Reduced Motion:** When `prefers-reduced-motion: reduce` matches, orbits
  freeze, damping turns off, camera flights snap immediately, and CSS
  transitions turn off. The continuous `requestAnimationFrame` loop stops, and
  the scene renders one frame on demand for each interaction, texture load, or
  resize. The ray-traced black hole replaces the stand-in in one frame, without
  a fade. Live changes to the media query stop or restart the loop immediately.

## Rules

### Semantic Route Rule

Every visible navigation or catalog control is a real link (`<a>`) with a valid
fragment or Bandcamp destination. Only interactive UI state controls
(`All releases` and mobile sheet `Listen` / `Hide`) use `<button>`.

### Focus System

All focusable elements use `:focus-visible` with a `3px` solid outline in Bright
Bone, `4px` offset, and a `6px` Void contrast shadow ring.

### Error Page

The static error page (`public/404.html` and `public/404.css`) uses Void, Bone,
Bright Bone, and Ember, wraps text at any width through 200% enlargement, and
provides a `44px` minimum return link to `/`.
