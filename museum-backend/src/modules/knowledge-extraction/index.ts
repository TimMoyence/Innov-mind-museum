import { ExtractionWorker } from '@modules/knowledge-extraction/adapters/primary/extraction.worker';
import { TypeOrmArtworkKnowledgeRepo } from '@modules/knowledge-extraction/adapters/secondary/pg/typeorm-artwork-knowledge.repo';
import { TypeOrmMuseumEnrichmentRepo } from '@modules/knowledge-extraction/adapters/secondary/pg/typeorm-museum-enrichment.repo';
import { WebPageRepositoryPg } from '@modules/knowledge-extraction/adapters/secondary/pg/web-page.repository.pg';
import { ArtworkKnowledge } from '@modules/knowledge-extraction/domain/artwork-knowledge/artwork-knowledge.entity';
import { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';
import { buildPageReader } from '@modules/knowledge-extraction/useCase/extraction/page-reader.service';
import { DbLookupService } from '@modules/knowledge-extraction/useCase/lookup/db-lookup.service';
import { logger } from '@shared/logger/logger';
import { env } from '@src/config/env';

import type { ArtworkKnowledgeRepoPort } from '@modules/knowledge-extraction/domain/ports/artwork-knowledge-repo.port';
import type { ExtractionQueuePort } from '@modules/knowledge-extraction/domain/ports/extraction-queue.port';
import type { DataSource } from 'typeorm';

export interface BuiltKnowledgeExtractionModule {
  dbLookup: DbLookupService;
  extractionQueue?: ExtractionQueuePort;
  artworkKnowledgeRepo: ArtworkKnowledgeRepoPort;
  close: () => Promise<void>;
}

export class KnowledgeExtractionModule {
  build(dataSource: DataSource): BuiltKnowledgeExtractionModule {
    const pages = new WebPageRepositoryPg(dataSource);
    const readOnly: BuiltKnowledgeExtractionModule = {
      dbLookup: new DbLookupService(
        pages,
        new TypeOrmMuseumEnrichmentRepo(dataSource.getRepository(MuseumEnrichment)),
      ),
      artworkKnowledgeRepo: new TypeOrmArtworkKnowledgeRepo(
        dataSource.getRepository(ArtworkKnowledge),
      ),
      close: () => Promise.resolve(),
    };

    if (!env.extractionWorkerEnabled) {
      logger.info('knowledge_extraction_disabled', { reason: 'extraction_worker_flag_off' });
      return readOnly;
    }

    const openAiApiKey = env.llm.openAiApiKey;
    if (!openAiApiKey) {
      logger.warn('knowledge_extraction_no_openai_key', {
        reason: 'OPENAI_API_KEY required to read web pages — pipeline degraded to db-lookup only',
      });
      return readOnly;
    }

    const { llmModel, scrapeTimeoutMs, queueConcurrency, queueRateLimit } = env.extraction;
    const reader = buildPageReader(pages, { openAiApiKey, llmModel, timeoutMs: scrapeTimeoutMs });
    const worker = new ExtractionWorker(reader, {
      concurrency: queueConcurrency,
      rateLimitMax: queueRateLimit,
      connection: {
        host: env.redis.host,
        port: env.redis.port,
        password: env.redis.password,
        maxRetriesPerRequest: null,
        enableOfflineQueue: false,
      },
    });
    worker.start();
    logger.info('knowledge_extraction_started', { llmModel, concurrency: queueConcurrency });

    return { ...readOnly, extractionQueue: worker, close: () => worker.close() };
  }
}
