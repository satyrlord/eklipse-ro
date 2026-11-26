import { orreryReleases } from "./release-catalog.ts";
import type { OrreryRelease } from "./release-catalog.ts";

const releaseBySlug = new Map(orreryReleases.map((release) => [release.slug, release]));

const INDEX_BEGIN = "<!-- catalog-index:begin -->";
const INDEX_END = "<!-- catalog-index:end -->";
const CURRENT_BEGIN = "<!-- release-sequence:begin -->";
const CURRENT_END = "<!-- release-sequence:end -->";
const ARCHIVE_BEGIN = "<!-- archive-track:begin -->";
const ARCHIVE_END = "<!-- archive-track:end -->";

function playerSource(playerId: string): string {
  return `https://bandcamp.com/EmbeddedPlayer/album=${playerId}/size=large/bgcol=080706/linkcol=ff6748/tracklist=false/artwork=none/transparent=true/`;
}

function renderIndexItem(release: OrreryRelease): string {
  const edition = release.edition ? ` <small>${release.edition}</small>` : "";
  return `              <li>
                <a class="index-link index-link--${release.slug}" href="#release-${release.slug}" data-release="${release.slug}" aria-label="${release.title}, ${release.dateLabel}">
                  <span class="index-swatch" aria-hidden="true"></span>
                  <span class="index-year">${release.year}</span>
                  <span class="index-name">${release.mainTitle}${edition}</span>
                </a>
              </li>`;
}

function renderCatalogIndex(): string {
  const currentItems = orreryReleases.filter((release) => release.kind === "current").map(renderIndexItem).join("\n");
  const archiveItems = orreryReleases.filter((release) => release.kind === "archive").map(renderIndexItem).join("\n");

  return `${INDEX_BEGIN}
          <div class="catalog-group catalog-group--current">
            <h2 id="index-current">Current editions</h2>
            <ol aria-labelledby="index-current">
${currentItems}
            </ol>
          </div>
          <div class="catalog-group catalog-group--archive">
            <h2 id="index-archive">Original versions</h2>
            <ol aria-labelledby="index-archive">
${archiveItems}
            </ol>
          </div>
          ${INDEX_END}`;
}

function relationLabel(release: OrreryRelease): { targetSlug: string; text: string } | undefined {
  if (!release.pairOf) {
    return undefined;
  }
  const paired = releaseBySlug.get(release.pairOf)!;
  const prefix = release.kind === "archive" ? "Remastered as" : "Remaster of";
  return {
    targetSlug: paired.slug,
    text: `${prefix} ${paired.title}, ${paired.year}`,
  };
}

function renderRelationLink(release: OrreryRelease): string {
  const relation = relationLabel(release);
  if (!relation) {
    return "";
  }
  return `\n              <a class="release-relation" href="#release-${relation.targetSlug}" data-release-target="${relation.targetSlug}"><span class="relation-tether" aria-hidden="true"></span><span>${relation.text}</span><svg class="outbound-icon relation-arrow" aria-hidden="true"><use href="#arrow-right"></use></svg></a>`;
}

function renderCurrentRelease(release: OrreryRelease, index: number): string {
  const lazyAttribute = index === 0 ? "" : ' loading="lazy"';
  const description = release.description
    ? `\n              ${release.description.replace(/^<p>/, '<p class="release-description">')}`
    : "";
  const relation = renderRelationLink(release);

  return `        <article class="release-card release-card--current release-card--${release.slug}" id="release-${release.slug}" data-release="${release.slug}" data-kind="current" aria-labelledby="title-${release.slug}">
          <div class="release-head">
            <a class="release-cover-link" href="${release.href}" aria-label="${release.title} on Bandcamp">
              <img src="/assets/covers/${release.cover}" alt="${release.coverAlt}" width="${release.coverWidth}" height="${release.coverHeight}" decoding="async"${lazyAttribute} />
            </a>
            <div class="release-heading-group">
              <p class="release-meta"><span class="release-accent-bar" aria-hidden="true"></span><span>Current edition · <time datetime="${release.datetime}">${release.dateLabel}</time></span></p>
              <h3 class="release-title" id="title-${release.slug}">${release.heading}</h3>
            </div>
            <button class="sheet-toggle" type="button" aria-expanded="false" aria-controls="details-${release.slug}" hidden>Details</button>
          </div>
          <div class="release-details" id="details-${release.slug}">${description}${relation}
              <iframe class="bandcamp-player" title="${release.title} by eklipse — Bandcamp album player" src="${playerSource(release.playerId!)}" seamless loading="lazy"></iframe>
          </div>
          <div class="release-actions">
            <a class="primary-action btn btn-primary" href="${release.href}">Open album on Bandcamp <svg class="outbound-icon" aria-hidden="true"><use href="#arrow-out"></use></svg></a>
            <button class="panel-back" type="button" hidden>Back to system</button>
          </div>
        </article>`;
}

function renderArchiveRelease(release: OrreryRelease): string {
  const relation = renderRelationLink(release);

  return `        <article class="release-card release-card--archive release-card--${release.slug}" id="release-${release.slug}" data-release="${release.slug}" data-kind="archive" aria-labelledby="title-${release.slug}">
          <div class="release-head">
            <a class="release-cover-link" href="${release.href}" aria-label="${release.title} on Bandcamp">
              <img src="/assets/covers/${release.cover}" alt="${release.coverAlt}" width="${release.coverWidth}" height="${release.coverHeight}" decoding="async" loading="lazy" />
            </a>
            <div class="release-heading-group">
              <p class="release-meta"><span class="release-accent-bar" aria-hidden="true"></span><span>Original version · <time datetime="${release.datetime}">${release.dateLabel}</time></span></p>
              <h3 class="release-title" id="title-${release.slug}">${release.heading}</h3>
            </div>
            <button class="sheet-toggle" type="button" aria-expanded="false" aria-controls="details-${release.slug}" hidden>Details</button>
          </div>
          <div class="release-details" id="details-${release.slug}">${relation}
          </div>
          <div class="release-actions">
            <a class="primary-action btn btn-primary" href="${release.href}">Open on Bandcamp <svg class="outbound-icon" aria-hidden="true"><use href="#arrow-out"></use></svg></a>
            <button class="panel-back" type="button" hidden>Back to system</button>
          </div>
        </article>`;
}

function renderReleaseSequence(): string {
  const articles = orreryReleases
    .filter((release) => release.kind === "current")
    .map((release, index) => renderCurrentRelease(release, index));
  return `${CURRENT_BEGIN}\n${articles.join("\n\n")}\n        ${CURRENT_END}`;
}

function renderArchiveTrack(): string {
  const articles = orreryReleases
    .filter((release) => release.kind === "archive")
    .map((release) => renderArchiveRelease(release));
  return `${ARCHIVE_BEGIN}\n${articles.join("\n\n")}\n        ${ARCHIVE_END}`;
}

function replaceRegion(source: string, begin: string, end: string, replacement: string, label: string): string {
  const beginIndex = source.indexOf(begin);
  const endIndex = source.indexOf(end);
  if (beginIndex === -1 || endIndex === -1 || endIndex < beginIndex) {
    throw new Error(`index.html must contain one ${label} marker pair`);
  }
  return `${source.slice(0, beginIndex)}${replacement}${source.slice(endIndex + end.length)}`;
}

export function renderCatalog(source: string): string {
  const withIndex = replaceRegion(source, INDEX_BEGIN, INDEX_END, renderCatalogIndex(), "catalog-index");
  const withSequence = replaceRegion(withIndex, CURRENT_BEGIN, CURRENT_END, renderReleaseSequence(), "release-sequence");
  return replaceRegion(withSequence, ARCHIVE_BEGIN, ARCHIVE_END, renderArchiveTrack(), "archive-track");
}
