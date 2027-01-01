import type { MuseumEnrichmentView } from '@modules/museum/domain/enrichment/enrichment.types';
import type { MuseumEnrichmentCachePort } from '@modules/museum/domain/ports/museum-enrichment-cache.port';

export class InMemoryEnrichmentCache implements MuseumEnrichmentCachePort {
  private readonly rows = new Map<string, MuseumEnrichmentView>();

  async findFresh(input: {
    museumId: number;
    locale: string;
    freshWindowMs: number;
    now?: Date;
  }): Promise<MuseumEnrichmentView | null> {
    const row = this.rows.get(`${String(input.museumId)}:${input.locale}`);
    if (!row) return null;
    const now = (input.now ?? new Date()).getTime();
    const fetchedAt = new Date(row.fetchedAt).getTime();
    if (now - fetchedAt > input.freshWindowMs) return null;
    return row;
  }

  async upsert(input: MuseumEnrichmentView): Promise<void> {
    this.rows.set(`${String(input.museumId)}:${input.locale}`, input);
  }

  async findStaleRows(): Promise<{ museumId: number; locale: string }[]> {
    return [];
  }

  async deleteStaleSince(): Promise<number> {
    return 0;
  }
}

export const makeEnrichmentView = (
  overrides: Partial<MuseumEnrichmentView> = {},
): MuseumEnrichmentView => ({
  museumId: 1,
  locale: 'fr',
  summary: 'Famous Paris museum',
  wikidataQid: 'Q19675',
  website: 'https://www.louvre.fr',
  phone: null,
  imageUrl: null,
  openingHours: null,
  admissionFees: null,
  collections: null,
  currentExhibitions: null,
  accessibility: null,
  fetchedAt: new Date('2026-04-22T10:00:00Z').toISOString(),
  ...overrides,
});
