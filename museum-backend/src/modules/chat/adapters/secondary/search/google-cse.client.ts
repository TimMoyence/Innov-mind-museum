import { resultLimit, searchWeb } from './search-web';

import type {
  SearchResult,
  WebSearchProvider,
  WebSearchQuery,
} from '@modules/chat/domain/ports/web-search.port';

const GOOGLE_CSE_API_URL = 'https://www.googleapis.com/customsearch/v1';

export interface GoogleCseConfig {
  apiKey: string;
  cseId: string;
}

interface GoogleCseApiItem {
  link: string;
  title: string;
  snippet: string;
}

interface GoogleCseApiResponse {
  items?: GoogleCseApiItem[];
}

export class GoogleCseClient implements WebSearchProvider {
  readonly name = 'google-cse';

  constructor(private readonly config: GoogleCseConfig) {}

  async search(query: WebSearchQuery): Promise<SearchResult[]> {
    const params = new URLSearchParams({
      key: this.config.apiKey,
      cx: this.config.cseId,
      q: query.query,
      num: String(resultLimit(query)),
    });
    return await searchWeb<GoogleCseApiResponse>({
      engine: 'google_cse',
      query,
      url: `${GOOGLE_CSE_API_URL}?${params.toString()}`,
      read: ({ items }) =>
        (Array.isArray(items) ? items : []).map((r) => ({
          url: r.link,
          title: r.title,
          snippet: r.snippet,
        })),
    });
  }
}
