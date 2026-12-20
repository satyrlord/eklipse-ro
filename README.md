# eklipse website

A static single-page site for **eklipse**, a Romanian underground electronic
music project. The site presents the full catalog and directs listeners to the
official Bandcamp pages.

## Product

- One responsive single-page experience with a space theme.
- The first viewport presents `Introspection I (remastered edition)`.
- The interface and metadata use English.
- Outbound links go only to official eklipse Bandcamp pages.
- The site is static and read-only.
- The site has no forms, comments, authentication, analytics, or server code.

Product facts are in [PRODUCT.md](PRODUCT.md). Repository rules are in
[AGENTS.md](AGENTS.md).

## Runtime

Use Node.js 26.13.1 or a later Node.js 26 LTS release. The repository requires
Node.js 26 for local development, tests, and production builds.

The CI and deployment workflows use Node.js 26.13.1. Update older Node.js
installations before you run project commands.

Pull requests run `npm run ci` and build to `tmp/quality-dist`.
These checks do not publish deployment files.

## Stack

- Vite builds and serves the static site.
- TypeScript checks the application and tool configuration.
- `three` renders the progressive WebGL Orrery catalog scene.
- Tailwind CSS and daisyUI provide the eklipse theme and action components.
- Vitest runs policy and unit tests.
- `@vitest/coverage-v8` records unit coverage.
- Playwright verifies the production build in Chromium.
- `vite-plugin-istanbul` instruments browser test builds.
- NYC reports browser coverage.
- jsdom provides DOM fixtures for static policy tests.
- tsx runs the cross-platform browser test script.
- markdownlint-cli2 checks root Markdown files and Markdown files under
  `.github`.
- Fallow checks unused code and dependency use.

The exact dependency versions are in [package.json](package.json).

`markdownlint-cli2` 0.24.2 requires patched `markdown-it` 15.0.3, `smol-toml`
1.9.1, and `re2js` 2.9.1 directly. The `micromark-extension-math@3.1.0`
override selects KaTeX 0.19.1 to keep the
[inherited option handling fix](https://github.com/advisories/GHSA-238p-pmpm-9mq7).
Parent-scoped overrides on `nyc@18.0.0`, `rimraf@6.1.4`, and
`test-exclude@8.0.0` select `glob` 14.0.6, `rimraf` 6.1.4, and `minimatch`
11.0.19 to resolve
[GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4),
[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), and
[GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w).
`minimatch` 11.0.19 also resolves GHSA-2mvf-44v5-7m6v, GHSA-49wm-jrhm-7jr8,
and GHSA-x3pc-7mcg-p4r2. These advisories are in the
[upstream advisory list](https://github.com/isaacs/minimatch/security/advisories).
After you change the `minimatch` version, run `npm update minimatch`. This
command refreshes the lockfile entry that `glob` uses.
Remove each override when its parent dependency requires a safe version. Use
`npm audit` to check direct dependencies and their dependencies after an
update.

`braces` 3.0.3 remains in the Markdown linting dependency chain.
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) has no
published patch as of 2026-10-23. The lint command uses three fixed patterns
from `package.json`. These patterns contain no braces. Keep lint patterns and
configuration under review. Recheck upstream releases before changing this
dependency. This development dependency finding remains unresolved.

The application has no frontend framework. It uses semantic HTML, a TypeScript
browser runtime, the progressive WebGL Orrery scene, and a static base catalog
fallback. Tailwind CSS and daisyUI extend that system. They do not replace the
documented visual direction.
