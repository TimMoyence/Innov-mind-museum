import type { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';

export interface MuseumEnrichmentRepoPort {
  searchByName(searchTerm: string, locale: string, limit?: number): Promise<MuseumEnrichment[]>;
}
