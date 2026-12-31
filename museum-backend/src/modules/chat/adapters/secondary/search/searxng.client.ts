import { resultLimit, searchWeb } from './search-web';

import type {
  SearchResult,
  WebSearchProvider,
  WebSearchQuery,
} from '@modules/chat/domain/ports/web-search.port';

interface SearxngApiResult {
  url: string;
  title: string;
  content: string;
}

interface SearxngApiResponse {
  results?: SearxngApiResult[];
}

export class SearxngClient implements WebSearchProvider {
  readonly name = 'searxng';

  constructor(private readonly instances: string[]) {}

  async search(query: WebSearchQuery): Promise<SearchResult[]> {
    const params = new URLSearchParams({ q: query.query, format: 'json' });
    for (const instance of this.instances) {
      const results = await searchWeb<SearxngApiResponse>({
        engine: 'searxng',
        query,
        url: `${instance}/search?${params.toString()}`,
        context: { instance },
        read: (data) =>
          (Array.isArray(data.results) ? data.results : [])
            .slice(0, resultLimit(query))
            .map((r) => ({ url: r.url, title: r.title, snippet: r.content })),
      });
      if (results.length > 0) return results;
    }
    return [];
  }
}
