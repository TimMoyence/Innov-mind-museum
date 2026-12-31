import type { ArtworkFacts } from './knowledge-base.port';

export interface WikidataKbDumpRepositoryPort {
  findFactsBySearchTerm(searchTerm: string, language?: string): Promise<ArtworkFacts | null>;

  upsert(searchTerm: string, language: string | undefined, facts: ArtworkFacts): Promise<void>;
}
