import { resultLimit, searchWeb } from './search-web';

import type {
  SearchResult,
  WebSearchProvider,
  WebSearchQuery,
} from '@modules/chat/domain/ports/web-search.port';

const DUCKDUCKGO_API_URL = 'https://api.duckduckgo.com/';

interface DuckDuckGoRelatedTopic {
  FirstURL?: string;
  Text?: string;
}

interface DuckDuckGoApiResponse {
  Heading?: string;
  AbstractText?: string;
  AbstractURL?: string;
  RelatedTopics?: unknown[];
}

const readResults = (data: DuckDuckGoApiResponse): SearchResult[] => {
  const results: SearchResult[] = [];
  if (data.AbstractText && data.AbstractURL) {
    results.push({
      url: data.AbstractURL,
      title: data.Heading ?? data.AbstractText,
      snippet: data.AbstractText,
    });
  }
  for (const entry of Array.isArray(data.RelatedTopics) ? data.RelatedTopics : []) {
    const { FirstURL, Text } = entry as DuckDuckGoRelatedTopic;
    if (FirstURL && Text) results.push({ url: FirstURL, title: Text, snippet: Text });
  }
  return results;
};

export class DuckDuckGoClient implements WebSearchProvider {
  readonly name = 'duckduckgo';

  async search(query: WebSearchQuery): Promise<SearchResult[]> {
    const params = new URLSearchParams({ q: query.query, format: 'json', no_html: '1' });
    return await searchWeb<DuckDuckGoApiResponse>({
      engine: 'duckduckgo',
      query,
      url: `${DUCKDUCKGO_API_URL}?${params.toString()}`,
      read: (data) => readResults(data).slice(0, resultLimit(query)),
    });
  }
}
