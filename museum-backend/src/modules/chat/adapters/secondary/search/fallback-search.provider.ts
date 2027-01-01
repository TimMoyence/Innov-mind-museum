import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

import type {
  SearchResult,
  WebSearchProvider,
  WebSearchQuery,
} from '@modules/chat/domain/ports/web-search.port';

export class FallbackSearchProvider implements WebSearchProvider {
  readonly name = 'fallback';

  constructor(private readonly providers: WebSearchProvider[]) {}

  async search(query: WebSearchQuery): Promise<SearchResult[]> {
    for (const provider of this.providers) {
      const providerName = provider.name ?? 'unknown';

      try {
        const results = await provider.search(query);

        if (results.length > 0) {
          logger.info('fallback_search_hit', {
            provider: providerName,
            resultCount: results.length,
          });
          return results;
        }

        logger.info('fallback_search_empty', {
          provider: providerName,
        });
      } catch (err) {
        logger.warn('fallback_search_provider_error', {
          provider: providerName,
          error: errorMessage(err),
        });
      }
    }

    logger.warn('fallback_search_all_failed');
    return [];
  }
}
