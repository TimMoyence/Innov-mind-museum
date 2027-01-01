import type { WebPage } from '@modules/knowledge-extraction/domain/web-page/web-page.entity';
import type {
  ArtworkFacts,
  MuseumFacts,
  ReadPage,
} from '@modules/knowledge-extraction/domain/web-page/web-page.types';

export const NOW = new Date('2027-01-01T12:00:00Z');

export const daysBefore = (days: number): Date => new Date(NOW.getTime() - days * 86_400_000);

export const makeArtworkFacts = (overrides: Partial<ArtworkFacts> = {}): ArtworkFacts => ({
  title: 'Les Époux Arnolfini',
  artist: null,
  date: null,
  period: null,
  technique: null,
  dimensions: null,
  location: null,
  description: null,
  context: null,
  ...overrides,
});

export const makeMuseumFacts = (overrides: Partial<MuseumFacts> = {}): MuseumFacts => ({
  name: 'Musée du Louvre',
  openingHours: null,
  admissionFees: null,
  currentExhibitions: null,
  collections: null,
  accessibility: null,
  ...overrides,
});

export const makeArtworkPage = (
  url: string,
  facts: Partial<ArtworkFacts> = {},
  ageInDays = 1,
): ReadPage => ({
  url,
  readAt: daysBefore(ageInDays),
  artwork: makeArtworkFacts(facts),
  museum: null,
});

export const makeStoredPage = (overrides: Partial<WebPage> = {}): WebPage => ({
  url: 'https://carnet-dart.fr/arnolfini',
  aliases: [],
  artworkNames: [],
  artistNames: [],
  museumNames: [],
  readAt: daysBefore(1),
  attemptedAt: overrides.readAt ?? daysBefore(1),
  artwork: null,
  museum: null,
  ...overrides,
});

export const makeMuseumPage = (
  url: string,
  facts: Partial<MuseumFacts> = {},
  ageInDays = 1,
): ReadPage => ({
  url,
  readAt: daysBefore(ageInDays),
  artwork: null,
  museum: makeMuseumFacts(facts),
});
