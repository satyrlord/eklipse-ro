# Project glossary

Use these technical terms in project documents and agent instructions.
Keep published release titles, tool names, and code identifiers exact.
For skill workflow terms, read the
[skill glossary](.github/skills/create-skill/GLOSSARY.md).

- **Accretion disk:** The thin ring of hot gas that orbits the black hole. Its
  inner edge is at 3 Schwarzschild radii.
- **Archive original:** One of the three original editions in the archive. Each
  has a Bandcamp link and no player.
- **Bandcamp player:** An official album player inside an HTML iframe.
- **Broken year axis:** A radial year scale that compresses the empty years from
  2012 through 2019 between two linear year bands.
- **Build:** The process that creates static production files from source files.
- **Catalog:** The current releases and archive originals that the site
  presents.
- **Catalog ledger:** The release records in `src/release-catalog.ts`. These
  records include current releases and archive originals.
- **CI:** Continuous integration. The repository uses `npm run ci` for its
  aggregate checks.
- **Contract:** A requirement that the implementation and its tests must meet.
- **Coverage:** A measurement of code that tests execute. It does not prove
  correct behavior.
- **cPanel:** The hosting control panel for the production site.
- **CSP:** Content Security Policy. HTTP response rules that restrict the
  resources a page can load.
- **DOM:** Document Object Model. The browser representation of an HTML
  document.
- **Fixture:** Input or state that a test uses.
- **Focus pose:** The camera position that centers one selected cover plate in
  the free viewport area.
- **Gate:** A group of checks that must pass before a specified action.
- **Iframe:** An HTML element that contains a separate page.
- **Junction:** A Windows directory link. The local skill junctions point to
  `.github/skills`.
- **Ledger release:** A release in the catalog ledger. Only current releases
  have players.
- **Orbit:** A circular path around the black hole at the radius for one release
  year.
- **Overview pose:** The camera position that shows all eleven orbits inside the
  free viewport area.
- **Photon ring:** The thin bright ring at the shadow edge. Light that circles
  the black hole one or more times makes this ring.
- **Plate:** A billboarded WebGL cover plane that orbits the black hole.
- **Production artifact:** The static files that a build creates for deployment.
- **Recovery link:** A direct album link beside or beneath a player. The link
  remains available if the player fails.
- **Runtime:** Code that executes in the browser after the page loads.
- **Schwarzschild radius:** The event horizon radius of a non-rotating black
  hole. The Orrery sets all black-hole sizes from this radius.
- **Shadow:** The dark area at the center of the black-hole image. Light rays
  that point into this area fall into the black hole.
- **Static site:** A site that serves files without a server-side application.
- **Temporary artifact:** A work file under ignored `tmp/`. It does not define a
  product requirement.
- **Test ledger helper:** The re-exports in `tests/helpers/release-ledger.ts`.
  Tests use these source records to check the rendered catalog.
- **Tether:** A curved ember line that connects an original plate to its
  remastered edition plate.
- **Token:** A named design value, such as a CSS color or spacing variable.
- **Viewport:** The area in which a browser displays the page.

Design names such as *plate*, *orbit*, *tether*, *broken year axis*,
*overview pose*, and *focus pose* identify Orrery components.
[DESIGN.md](DESIGN.md) defines their visual roles.
