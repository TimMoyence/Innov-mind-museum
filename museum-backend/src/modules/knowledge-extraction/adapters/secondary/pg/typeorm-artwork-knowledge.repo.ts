import { logger } from '@shared/logger/logger';

import type { ArtworkKnowledge } from '@modules/knowledge-extraction/domain/artwork-knowledge/artwork-knowledge.entity';
import type { ArtworkKnowledgeRepoPort } from '@modules/knowledge-extraction/domain/ports/artwork-knowledge-repo.port';
import type { Repository } from 'typeorm';

export class TypeOrmArtworkKnowledgeRepo implements ArtworkKnowledgeRepoPort {
  constructor(private readonly repo: Repository<ArtworkKnowledge>) {}

  async findByTitleAndLocale(title: string, locale: string): Promise<ArtworkKnowledge | null> {
    return await this.repo
      .createQueryBuilder('ak')
      .where('LOWER(ak.title) = LOWER(:title)', { title })
      .andWhere('ak.locale = :locale', { locale })
      .getOne();
  }

  async findById(id: string, museumId?: number | null): Promise<ArtworkKnowledge | null> {
    const scopedMuseumId = typeof museumId === 'number' ? museumId : null;
    if (scopedMuseumId === null) {
      logger.warn('artwork_knowledge_find_by_id_unscoped', {
        reason: 'museumId not provided — global read (cross-tenant scope disabled)',
      });
    }
    return await this.repo
      .createQueryBuilder('ak')
      .where('ak.id = :id', { id })
      .andWhere(
        '(:museumId::integer IS NULL OR ak.museum_id IS NULL OR ak.museum_id = :museumId)',
        { museumId: scopedMuseumId },
      )
      .getOne();
  }
}
