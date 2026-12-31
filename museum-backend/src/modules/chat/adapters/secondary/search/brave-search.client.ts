import { resultLimit, searchWeb } from './search-web';

import type {
  SearchResult,
  WebSearchProvider,
  WebSearchQuery,
} from '@modules/chat/domain/ports/web-search.port';

const BRAVE_SEARCH_API_URL = 'https://api.search.brave.com/res/v1/web/search';

interface BraveApiResult {
  url: string;
  title: string;
  description: string;
}

interface BraveApiResponse {
  web?: {
    results?: BraveApiResult[];
  };
}

export class BraveSearchClient implements WebSearchProvider {
  readonly name = 'brave';

  constructor(private readonly apiKey: string) {}

  async search(query: WebSearchQuery): Promise<SearchResult[]> {
    const params = new URLSearchParams({ q: query.query, count: String(resultLimit(query)) });
    return await searchWeb<BraveApiResponse>({
      engine: 'brave',
      query,
      url: `${BRAVE_SEARCH_API_URL}?${params.toString()}`,
      init: {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip',
          'X-Subscription-Token': this.apiKey,
        },
      },
      read: (data) =>
        (data.web?.results ?? []).map((r) => ({
          url: r.url,
          title: r.title,
          snippet: r.description,
        })),
    });
  }
}
