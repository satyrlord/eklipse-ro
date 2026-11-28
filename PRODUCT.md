# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

The site uses Vite, TypeScript, Tailwind CSS, `@tailwindcss/vite`, daisyUI,
and `three`. `three` loads in a separate runtime chunk only when WebGL and
default text sizing are available. The site is static and single-page. It has no
server runtime, forms, comments, or user-submitted content. The static output
deploys to cPanel and keeps the site read-only. Exact dependency versions are
in [package.json](package.json).

The local quality gate uses Vitest, V8 coverage, Playwright, jsdom, Istanbul,
NYC, tsx, markdownlint-cli2, and Fallow. Production output contains no test or
coverage runtime.

## Users

The site serves new and existing listeners who want a visual route through the
project catalog.

## Product Purpose

Present eklipse as a Romanian underground electronic music project. Direct
visitors to the official Bandcamp project and album pages. The first viewport
presents the latest release, `Introspection I (remastered edition)`. The site
also makes the full catalog readable and reachable.

## Position

eklipse combines ambient layers and syncopated electronic beats with piano,
cello, and moments of rave intensity. The catalog began in Iași in 2001.

## Context

The site is a single-page promotional experience at eklipse.ro. Visitors learn
about the project, browse every release, and go to Bandcamp to listen or
purchase. Current and remastered editions lead. The three original versions
remain in a labeled archive group.

## Capabilities and Constraints

- One responsive single-page experience with a space theme.
- One WebGL black-hole Orrery renders when WebGL and default text sizing are
  available. A stand-in shadow shows until the ray-traced black hole is ready,
  so a slow shader compile does not block the page.
- One self-hosted static vector black-hole field renders in the base document
  when WebGL is unavailable, script loading fails, or text expands.
- The first viewport presents the latest release with its cover as a direct
  album link. Album artwork is never used as a page background.
- Release titles wrap with balanced line breaks (`text-wrap: balance`) in the
  Orrery panel and the base document. Edition labels sit on a secondary italic
  line below the main title.
- When root text size exceeds 16px or visitors increase text spacing, the site
  uses the flowing base layout and turns off the fixed Orrery view.
- Preserve readable content and reachable links through 200% text enlargement.
- Keep titles, descriptions, covers, and catalog links readable when the site
  script cannot load. Keep all eight Bandcamp players visible when scripting is
  disabled in the browser.
- In the Orrery view, one active release panel displays one release at a time
  and loads at most one Bandcamp player at a time.
- At 760px and below in the Orrery view, the release panel becomes a
  collapsible bottom sheet above a horizontal catalog index. The mobile view
  keeps the project summary and inline archive relation links visible.
- All links open in the same browser tab.
- English is the sole interface and metadata language.
- A short project description and a short description for every current release.
- Every Bandcamp player has a visible direct-album Bandcamp action link in the
  same panel or card.
- The main Bandcamp link, catalog link, and release actions visibly name
  Bandcamp.
- No user comments, forms, authentication, analytics, or user input.
- No server-side application code.
- Outbound links go only to official eklipse Bandcamp pages.
- The cPanel deployment target is `/home/eklipse/public_html`.

## Brand Commitments

- Artist name: eklipse. Always lowercase.
- Brand mark: Display the official graphical eklipse logo.
- Location: Brașov, Romania.
- Origin: Iași, Romania, in 2001.
- Visible footer copy uses `Brasov, Romania` for the project location.
- Space is the main visual subject.
- Official Bandcamp artwork is the primary release evidence. It is not a page
  background.

## Available Evidence

- [Official project page](https://eklipse-music.bandcamp.com/)
- [Official catalog](https://eklipse-music.bandcamp.com/music)
- The official Bandcamp catalog lists eleven releases with artwork and release
  facts.
- The supplied sources provide no verified evidence for testimonials, press
  quotes, audience metrics, or performance claims.
- Do not add these claims without evidence.

## Product Principles

- Let the music and original album artwork lead.
- Keep the route from discovery to Bandcamp obvious.
- Keep the site read-only with a small attack surface.
- Use factual copy from the official catalog.
- Make the catalog clear on mobile and desktop.
- Use 768px derived cover textures in `public/assets/covers/orbit/` for WebGL
  plates. Preserve the full 1200px covers for the base document and panel.

## Accessibility and Inclusion

Use semantic HTML. Provide visible keyboard focus, sufficient contrast,
meaningful image alternatives, and reduced-motion support.
