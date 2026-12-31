import { resultLimit, searchWeb } from './search-web';

import type {
  SearchResult,
  WebSearchProvider,
  WebSearchQuery,
} from '@modules/chat/domain/ports/web-search.port';

const TAVILY_API_URL = 'https://api.tavily.com/search';

interface TavilyApiResult {
  url: string;
  title: string;
  content: string;
}

interface TavilyApiResponse {
  results?: TavilyApiResult[];
}

export class TavilyClient implements WebSearchProvider {
  readonly name = 'tavily';

  constructor(private readonly apiKey: string) {}

  async search(query: WebSearchQuery): Promise<SearchResult[]> {
    return await searchWeb<TavilyApiResponse>({
      engine: 'tavily',
      query,
      url: TAVILY_API_URL,
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: this.apiKey,
          query: query.query,
          max_results: resultLimit(query),
          search_depth: 'basic',
          include_answer: false,
        }),
      },
      read: (data) =>
        (data.results ?? []).map((r) => ({ url: r.url, title: r.title, snippet: r.content })),
    });
  }
}
