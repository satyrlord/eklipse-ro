import assert from "node:assert/strict";
import { test } from "vitest";
import {
  archiveReleaseLedger,
  bandcampCatalogUrl,
  bandcampProjectUrl,
  currentReleaseLedger,
} from "./helpers/release-ledger.ts";
import { orreryReleases } from "../src/release-catalog.ts";
import { attribute, document, elements, hasClass, html, notFoundDocument, textContent } from "./helpers/site-fixture.ts";

function normalizedText(node: Element): string {
  return textContent(node).replace(/\s+/g, " ").trim();
}

function oneAlbumHref(article: Element): string {
  const hrefs = new Set(
    elements(article, "a")
      .map((link) => attribute(link, "href"))
      .filter((href) => href?.includes("/album/")),
  );

  assert.equal(hrefs.size, 1, "each release must use one official album destination");
  return [...hrefs][0]!;
}

test("the current-release ledger keeps exact URLs, titles, chronology, and players", () => {
  const releases = elements(document, "article").filter((article) => hasClass(article, "release-card--current"));
  const actual = releases.map((release) => {
    const title = elements(release, "h3")[0]!;
    const time = elements(release, "time")[0]!;
    const player = elements(release, "iframe")[0]!;
    const playerId = attribute(player, "src")?.match(/\/album=(\d+)\//)?.[1];

    return {
      href: oneAlbumHref(release),
      title: normalizedText(title),
      datetime: attribute(time, "datetime"),
      playerId,
    };
  });

  assert.deepEqual(actual, currentReleaseLedger);
});

test("each current release has one description before its player inside release details", () => {
  const releases = elements(document, "article").filter((article) => hasClass(article, "release-card--current"));

  for (const release of releases) {
    const details = elements(release, "div").find((node) => hasClass(node, "release-details"))!;
    const children = [...details.children];
    const descriptionIndex = children.findIndex((node) => hasClass(node, "release-description"));
    const playerIndex = children.findIndex((node) => node.nodeName === "IFRAME");

    assert.notEqual(descriptionIndex, -1, `${normalizedText(elements(release, "h3")[0]!)} needs a description`);
    assert.ok(playerIndex > descriptionIndex, `${normalizedText(elements(release, "h3")[0]!)} needs its player after the description`);
  }
});

test("the archive ledger keeps exact URLs, titles, labels, and no players", () => {
  const releases = elements(document, "article").filter((article) => hasClass(article, "release-card--archive"));
  const actual = releases.map((release) => {
    const title = elements(release, "h3")[0]!;
    const time = elements(release, "time")[0]!;
    const action = elements(release, "a").find((node) => hasClass(node, "primary-action"))!;

    assert.equal(normalizedText(action), "Open album on Bandcamp");
    assert.equal(elements(release, "p").filter((node) => hasClass(node, "release-description")).length, 0);

    return {
      href: oneAlbumHref(release),
      title: normalizedText(title),
      label: normalizedText(time),
    };
  });

  assert.deepEqual(actual, archiveReleaseLedger);
  assert.equal(releases.flatMap((release) => elements(release, "iframe")).length, 0);
  assert.equal(
    releases.flatMap((release) => elements(release, "button")).filter((btn) => hasClass(btn, "sheet-toggle")).length,
    0,
  );
  // One cover per release card, one derived thumbnail per index row, plus the header and footer official logo.
  const indexImages = elements(document.getElementById("catalog-index")!, "img");
  assert.equal(indexImages.length, orreryReleases.length);
  assert.equal(elements(document, "img").length, orreryReleases.length * 2 + 2);
});

test("the latest release comes first with a linked cover and visible Bandcamp action", () => {
  const articles = elements(document, "article");
  assert.equal(articles.length, 11);

  const first = articles[0]!;
  assert.equal(attribute(first, "id"), "release-introspection-i-remastered");
  const coverLink = elements(first, "a").find((node) => hasClass(node, "release-cover-link"))!;
  assert.equal(attribute(coverLink, "href"), currentReleaseLedger[0]!.href);
  const coverImage = elements(coverLink, "img")[0]!;
  assert.equal(attribute(coverImage, "src"), "/assets/covers/introspection-i-remastered.jpg");
  assert.equal(attribute(coverImage, "alt"), "Introspection I (remastered edition) cover");
  assert.equal(attribute(coverImage, "loading"), undefined);
});

test("every current player has a visible direct-album Bandcamp action", () => {
  const releases = elements(document, "article").filter((article) => hasClass(article, "release-card--current"));

  for (const release of releases) {
    const action = elements(release, "a").find((node) => hasClass(node, "primary-action"));
    assert.ok(action, `${normalizedText(elements(release, "h3")[0]!)} needs a primary Bandcamp action`);
    assert.equal(normalizedText(action), "Open album on Bandcamp");
  }
});

test("catalog index groups all eleven releases with fragment links and Bandcamp routes", () => {
  const nav = document.getElementById("catalog-index");
  assert.ok(nav, "catalog index nav must exist");

  const currentGroup = elements(nav, "div").find((node) => hasClass(node, "catalog-group--current"))!;
  const archiveGroup = elements(nav, "div").find((node) => hasClass(node, "catalog-group--archive"))!;
  const currentLinks = elements(currentGroup, "a");
  const archiveLinks = elements(archiveGroup, "a");

  assert.equal(currentLinks.length, 8);
  assert.equal(archiveLinks.length, 3);

  const allIndexLinks = [...currentLinks, ...archiveLinks];
  assert.equal(elements(nav, "a").length, orreryReleases.length, "catalog index must not duplicate the Bandcamp link");
  assert.deepEqual(
    allIndexLinks.map((link) => attribute(link, "href")),
    orreryReleases.map((release) => `#release-${release.slug}`),
  );
  // Each row shows a derived thumbnail of its own official cover. The visible title names the row.
  assert.deepEqual(
    allIndexLinks.map((link) => {
      const thumbs = elements(link, "img");
      assert.equal(thumbs.length, 1, `${attribute(link, "href")} needs exactly one cover thumbnail`);
      assert.equal(attribute(thumbs[0]!, "alt"), "", "the index thumbnail is decorative");
      return attribute(thumbs[0]!, "src");
    }),
    orreryReleases.map((release) => `/assets/covers/index/${release.cover}`),
  );
  // Assistive technology reads the title and the full date once. The visible year is hidden from it.
  for (const [position, link] of allIndexLinks.entries()) {
    const release = orreryReleases[position]!;
    const year = elements(link, "span").find((node) => hasClass(node, "index-year"))!;
    assert.equal(attribute(year, "aria-hidden"), "true");
    const srDate = elements(link, "span").find((node) => hasClass(node, "sr-only"))!;
    assert.equal(normalizedText(srDate), `, ${release.dateLabel}`);
  }

  const projectLink = elements(document, "a").find((link) => hasClass(link, "project-link"))!;
  const footerLink = elements(document.querySelector("footer")!, "a")[0]!;
  assert.equal(normalizedText(projectLink), "eklipse on Bandcamp");
  assert.equal(attribute(projectLink, "href"), bandcampProjectUrl);
  assert.equal(normalizedText(footerLink), "Full catalog on Bandcamp");
  assert.equal(attribute(footerLink, "href"), bandcampCatalogUrl);
  assert.doesNotMatch(html, /arrow-out/, "outbound links must not render arrow-out icons");
});

test("only the three verified original-remaster pairs carry relation links", () => {
  const relationLinks = elements(document, "a").filter((link) => hasClass(link, "release-relation"));
  const pairs = relationLinks.map((link) => ({
    from: link.closest("article")?.id,
    to: attribute(link, "href"),
  }));

  assert.deepEqual(pairs, [
    { from: "release-introspection-i-remastered", to: "#release-introspection-i-original" },
    { from: "release-moonstone", to: "#release-moon-original" },
    { from: "release-sunfire", to: "#release-sun-original" },
    { from: "release-introspection-i-original", to: "#release-introspection-i-remastered" },
    { from: "release-moon-original", to: "#release-moonstone" },
    { from: "release-sun-original", to: "#release-sunfire" },
  ]);
});

test("base document has a static vector black hole, official logo, single h1, no inline styles, and factual copy", () => {
  const headings = elements(document, "h1");
  assert.equal(headings.length, 1);
  const headerLogo = elements(headings[0]!, "img")[0]!;
  assert.equal(attribute(headerLogo, "src"), "/assets/eklipse-logo.png");
  assert.equal(attribute(headerLogo, "alt"), "eklipse");
  const footerLogo = elements(document.querySelector("footer")!, "img")[0]!;
  assert.equal(attribute(footerLogo, "src"), "/assets/eklipse-logo.png");
  assert.equal(attribute(footerLogo, "alt"), "eklipse");
  const errorLogo = elements(notFoundDocument, "img")[0]!;
  assert.equal(attribute(errorLogo, "src"), "/assets/eklipse-logo.png");
  assert.equal(attribute(errorLogo, "alt"), "eklipse");
  assert.equal(elements(document, "svg").filter((svg) => hasClass(svg, "space-backdrop")).length, 1);
  assert.doesNotMatch(html, /\sstyle=/i, "HTML markup must not contain inline style attributes");
  assert.doesNotMatch(html, /project-origin/);
  assert.doesNotMatch(html, /Since 2001|Iasi, now Brasov/);
  assert.match(html, /Brasov, Romania/);
  assert.match(html, /The 2008 tracks remastered, plus new ones\./);
  assert.doesNotMatch(html, /breaktrance|definitive edition|eclectic mix/i, "descriptions stay factual, not templated genre lists");
  assert.doesNotMatch(html, /All concepts/i);
  assert.doesNotMatch(html, /Bandcamp player slot/i);
  assert.doesNotMatch(html, /importmap/i);
});
