import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

import type { SearchResult, WebSearchQuery } from '@modules/chat/domain/ports/web-search.port';

const HARD_RESULT_LIMIT = 10;

export const resultLimit = (query: WebSearchQuery): number =>
  Math.min(query.maxResults ?? 5, HARD_RESULT_LIMIT);

interface WebSearchCall<TResponse> {
  engine: string;
  query: WebSearchQuery;
  url: string;
  init?: RequestInit;
  read: (response: TResponse) => SearchResult[];
  context?: Record<string, string>;
}

export async function searchWeb<TResponse>({
  engine,
  query,
  url,
  init = { method: 'GET', headers: { Accept: 'application/json' } },
  read,
  context,
}: WebSearchCall<TResponse>): Promise<SearchResult[]> {
  if (!query.query.trim()) return [];
  try {
    const response = await fetch(url, { ...init, signal: query.signal });
    if (!response.ok) {
      logger.warn(`${engine}_search_http_error`, {
        status: response.status,
        ...context,
        query: query.query,
      });
      return [];
    }
    return read((await response.json()) as TResponse);
  } catch (err) {
    logger.warn(`${engine}_search_exception`, {
      error: errorMessage(err),
      ...context,
      query: query.query,
    });
    return [];
  }
}
