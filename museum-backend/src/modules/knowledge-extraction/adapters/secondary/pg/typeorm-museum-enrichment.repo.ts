import type { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';
import type { MuseumEnrichmentRepoPort } from '@modules/knowledge-extraction/domain/ports/museum-enrichment-repo.port';
import type { Repository } from 'typeorm';

export class TypeOrmMuseumEnrichmentRepo implements MuseumEnrichmentRepoPort {
  constructor(private readonly repo: Repository<MuseumEnrichment>) {}

  async searchByName(searchTerm: string, locale: string, limit = 3): Promise<MuseumEnrichment[]> {
    return await this.repo
      .createQueryBuilder('me')
      .where('me.name ILIKE :term', { term: `%${searchTerm}%` })
      .andWhere('me.locale = :locale', { locale })
      .orderBy('me.fetchedAt', 'DESC')
      .limit(limit)
      .getMany();
  }
}
