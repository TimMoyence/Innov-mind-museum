import type { ArtworkKnowledge } from '@modules/knowledge-extraction/domain/artwork-knowledge/artwork-knowledge.entity';

export interface ArtworkKnowledgeRepoPort {
  findByTitleAndLocale(title: string, locale: string): Promise<ArtworkKnowledge | null>;
  findById(id: string, museumId?: number | null): Promise<ArtworkKnowledge | null>;
}
