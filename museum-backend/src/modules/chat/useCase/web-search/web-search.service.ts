import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { unreadableTerm } from '@shared/security/unreadable-term';

import type {
  SearchResult,
  WebSearchProvider,
  WebSearchServiceConfig,
} from '@modules/chat/domain/ports/web-search.port';
import type { CacheService } from '@shared/cache/cache.port';

interface CacheEntry {
  results: SearchResult[];
}

export class WebSearchService {
  constructor(
    private readonly provider: WebSearchProvider,
    private readonly config: WebSearchServiceConfig,
    private readonly cacheService?: CacheService,
  ) {}

  private async readCache(cacheKey: string): Promise<SearchResult[] | undefined> {
    try {
      const cached = await this.cacheService?.get<CacheEntry>(cacheKey);
      if (cached) logger.info('web_search_cache_hit');
      return cached?.results;
    } catch {
      return undefined;
    }
  }

  async searchRaw(
    searchQuery: string,
    foundTtlSeconds = this.config.cacheTtlSeconds,
    maxResults = this.config.maxResults,
  ): Promise<SearchResult[]> {
    if (!searchQuery.trim()) return [];

    const cacheKey = `ws:search:${String(maxResults)}:${unreadableTerm(searchQuery)}`;

    const cached = await this.readCache(cacheKey);
    if (cached) return cached;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => {
        controller.abort();
      }, this.config.timeoutMs);

      try {
        const results = await Promise.race<SearchResult[]>([
          this.provider.search({
            query: searchQuery,
            maxResults,
            signal: controller.signal,
          }),
          new Promise<SearchResult[]>((_, reject) => {
            controller.signal.addEventListener('abort', () => {
              reject(new Error('WEB_SEARCH_TIMEOUT'));
            });
          }),
        ]);

        if (this.cacheService) {
          try {
            const ttlSeconds = results.length > 0 ? foundTtlSeconds : this.config.cacheTtlSeconds;
            await this.cacheService.set(cacheKey, { results }, ttlSeconds);
          } catch {}
        }

        logger.info('web_search_success', {
          resultCount: results.length,
        });
        return results;
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      const message = errorMessage(err);
      if (message === 'WEB_SEARCH_TIMEOUT') {
        logger.warn('web_search_timeout', {
          timeoutMs: this.config.timeoutMs,
        });
      } else {
        logger.warn('web_search_error', { error: message });
      }
      return [];
    }
  }
}
