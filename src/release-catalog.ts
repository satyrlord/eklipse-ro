export const bandcampProjectUrl = "https://eklipse-music.bandcamp.com/";
export const bandcampCatalogUrl = "https://eklipse-music.bandcamp.com/music";

export interface CurrentReleaseLedgerEntry {
  href: string;
  title: string;
  datetime: string;
  playerId: string;
}

export interface ArchiveReleaseLedgerEntry {
  href: string;
  title: string;
  label: string;
}

export type ReleaseLedgerEntry = CurrentReleaseLedgerEntry | ArchiveReleaseLedgerEntry;

export const currentReleaseLedger: CurrentReleaseLedgerEntry[] = [
  {
    href: "https://eklipse-music.bandcamp.com/album/introspection-i-remastered-edition",
    title: "Introspection I (remastered edition)",
    datetime: "2026-03-05",
    playerId: "1220626604",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/moonstone",
    title: "Moonstone",
    datetime: "2024-09-17",
    playerId: "19763814",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/sunfire",
    title: "Sunfire",
    datetime: "2023-08-04",
    playerId: "2406883175",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/nostalgia-remastered-edition",
    title: "Nostalgia (remastered edition)",
    datetime: "2022-04-21",
    playerId: "3728766971",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/empty-spaces-here",
    title: "Empty Spaces Here",
    datetime: "2021-10-09",
    playerId: "852466480",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/idolatry",
    title: "Idolatry",
    datetime: "2020-04-29",
    playerId: "4245822916",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/illusions",
    title: "Illusions",
    datetime: "2011-03-08",
    playerId: "3139998395",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/introspection-ii",
    title: "Introspection II",
    datetime: "2010-03-08",
    playerId: "2555382805",
  },
];

export const archiveReleaseLedger: ArchiveReleaseLedgerEntry[] = [
  {
    href: "https://eklipse-music.bandcamp.com/album/introspection-i-original-version",
    title: "Introspection I (original version)",
    label: "2009",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/moon-original-version",
    title: "Moon (original version)",
    label: "2008",
  },
  {
    href: "https://eklipse-music.bandcamp.com/album/sun-original-version",
    title: "Sun (original version)",
    label: "2006",
  },
];

export const releaseLedger: ReleaseLedgerEntry[] = [...currentReleaseLedger, ...archiveReleaseLedger];

interface CurrentReleaseMarkup {
  slug: string;
  mainTitle: string;
  edition?: string;
  year: number;
  cover: string;
  coverWidth: number;
  coverHeight: number;
  dateLabel: string;
  heading: string;
  coverAlt: string;
  description: string;
  pairOf?: string;
  startAngle: number;
  accent: string;
}

interface ArchiveReleaseMarkup {
  slug: string;
  mainTitle: string;
  edition: string;
  year: number;
  dateLabel: string;
  cover: string;
  coverWidth: number;
  coverHeight: number;
  heading: string;
  pairOf: string;
  startAngle: number;
  accent: string;
}

const currentReleaseMarkup: Record<string, CurrentReleaseMarkup> = {
  "Introspection I (remastered edition)": {
    slug: "introspection-i-remastered",
    mainTitle: "Introspection I",
    edition: "remastered edition",
    year: 2026,
    cover: "introspection-i-remastered.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    dateLabel: "5 March 2026",
    heading: "Introspection I <small>(remastered edition)</small>",
    coverAlt: "Introspection I (remastered edition) cover",
    description: "<p>Slow, melancholic pieces set against harsh, fast jungle.</p>",
    pairOf: "introspection-i-original",
    startAngle: -146,
    accent: "#ff6748",
  },
  Moonstone: {
    slug: "moonstone",
    mainTitle: "Moonstone",
    year: 2024,
    cover: "moonstone.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    dateLabel: "17 September 2024",
    heading: "Moonstone",
    coverAlt: "Moonstone album cover",
    description: "<p>The 2008 tracks remastered, plus new ones.</p>",
    pairOf: "moon-original",
    startAngle: -24,
    accent: "#e6b85e",
  },
  Sunfire: {
    slug: "sunfire",
    mainTitle: "Sunfire",
    year: 2023,
    cover: "sunfire.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    dateLabel: "4 August 2023",
    heading: "Sunfire",
    coverAlt: "Sunfire album cover",
    description: "<p>The 2006 tracks remastered, plus new ones.</p>",
    pairOf: "sun-original",
    startAngle: 114,
    accent: "#ffb33f",
  },
  "Nostalgia (remastered edition)": {
    slug: "nostalgia-remastered",
    mainTitle: "Nostalgia",
    edition: "remastered edition",
    year: 2022,
    cover: "nostalgia-remastered.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    dateLabel: "21 April 2022",
    heading: "Nostalgia <small>(remastered edition)</small>",
    coverAlt: "Nostalgia (remastered edition) cover",
    description: "<p>Begun around 1999. Sounds of the 1990s and early-2000s dance scene, reworked.</p>",
    startAngle: -84,
    accent: "#f39bb1",
  },
  "Empty Spaces Here": {
    slug: "empty-spaces-here",
    mainTitle: "Empty Spaces Here",
    year: 2021,
    cover: "empty-spaces-here.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    dateLabel: "9 October 2021",
    heading: "Empty Spaces Here",
    coverAlt: "Empty Spaces Here album cover",
    description: "<p>Twenty tracks.</p>",
    startAngle: 162,
    accent: "#d36e4f",
  },
  Idolatry: {
    slug: "idolatry",
    mainTitle: "Idolatry",
    year: 2020,
    cover: "idolatry.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    dateLabel: "29 April 2020",
    heading: "Idolatry",
    coverAlt: "Idolatry album cover",
    description: "<p>Twelve tracks.</p>",
    startAngle: 60,
    accent: "#ffb43f",
  },
  Illusions: {
    slug: "illusions",
    mainTitle: "Illusions",
    year: 2011,
    cover: "illusions.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    dateLabel: "8 March 2011",
    heading: "Illusions",
    coverAlt: "Illusions album cover",
    description: "<p>Twelve tracks, with drum and bass in the mix.</p>",
    startAngle: -154,
    accent: "#6ed7e7",
  },
  "Introspection II": {
    slug: "introspection-ii",
    mainTitle: "Introspection II",
    year: 2010,
    cover: "introspection-ii.jpg",
    coverWidth: 1200,
    coverHeight: 1106,
    dateLabel: "8 March 2010",
    heading: "Introspection II",
    coverAlt: "Introspection II album cover",
    description: "<p>Fourteen tracks.</p>",
    startAngle: -12,
    accent: "#72d6c2",
  },
};

const archiveReleaseMarkup: Record<string, ArchiveReleaseMarkup> = {
  "Introspection I (original version)": {
    slug: "introspection-i-original",
    mainTitle: "Introspection I",
    edition: "original version",
    year: 2009,
    dateLabel: "2009",
    cover: "introspection-i-original.jpg",
    coverWidth: 1200,
    coverHeight: 1106,
    heading: "Introspection I <small>(original version)</small>",
    pairOf: "introspection-i-remastered",
    startAngle: -112,
    accent: "#75d7c7",
  },
  "Moon (original version)": {
    slug: "moon-original",
    mainTitle: "Moon",
    edition: "original version",
    year: 2008,
    dateLabel: "2008",
    cover: "moon-original.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    heading: "Moon <small>(original version)</small>",
    pairOf: "moonstone",
    startAngle: -52,
    accent: "#c5d4ea",
  },
  "Sun (original version)": {
    slug: "sun-original",
    mainTitle: "Sun",
    edition: "original version",
    year: 2006,
    dateLabel: "2006",
    cover: "sun-original.jpg",
    coverWidth: 1200,
    coverHeight: 1200,
    heading: "Sun <small>(original version)</small>",
    pairOf: "sunfire",
    startAngle: 88,
    accent: "#ff9c58",
  },
};

export interface OrreryRelease {
  slug: string;
  kind: "current" | "archive";
  title: string;
  mainTitle: string;
  edition?: string;
  heading: string;
  href: string;
  datetime: string;
  dateLabel: string;
  year: number;
  cover: string;
  coverWidth: number;
  coverHeight: number;
  coverAlt: string;
  description?: string;
  playerId?: string;
  pairOf?: string;
  startAngle: number;
  accent: string;
}

export const orreryReleases: readonly OrreryRelease[] = [
  ...currentReleaseLedger.map((entry): OrreryRelease => {
    const markup = currentReleaseMarkup[entry.title]!;
    return {
      slug: markup.slug,
      kind: "current",
      title: entry.title,
      mainTitle: markup.mainTitle,
      edition: markup.edition,
      heading: markup.heading,
      href: entry.href,
      datetime: entry.datetime,
      dateLabel: markup.dateLabel,
      year: markup.year,
      cover: markup.cover,
      coverWidth: markup.coverWidth,
      coverHeight: markup.coverHeight,
      coverAlt: markup.coverAlt,
      description: markup.description,
      playerId: entry.playerId,
      pairOf: markup.pairOf,
      startAngle: markup.startAngle,
      accent: markup.accent,
    };
  }),
  ...archiveReleaseLedger.map((entry): OrreryRelease => {
    const markup = archiveReleaseMarkup[entry.title]!;
    return {
      slug: markup.slug,
      kind: "archive",
      title: entry.title,
      mainTitle: markup.mainTitle,
      edition: markup.edition,
      heading: markup.heading,
      href: entry.href,
      datetime: entry.label,
      dateLabel: markup.dateLabel,
      year: markup.year,
      cover: markup.cover,
      coverWidth: markup.coverWidth,
      coverHeight: markup.coverHeight,
      coverAlt: `${entry.title} cover`,
      pairOf: markup.pairOf,
      startAngle: markup.startAngle,
      accent: markup.accent,
    };
  }),
];
