import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

const USER_AGENT = 'Musaium/1.0 (https://musaium.com; contact@musaium.com)';
const DEFAULT_TIMEOUT_MS = 5_000;

export interface WikipediaSummary {
  title: string;
  extract: string;
  extractHtml: string | null;
  pageUrl: string;
}

export interface WikipediaClient {
  fetchSummary(input: { title: string; locale: string }): Promise<WikipediaSummary | null>;
}

function isValidLanguageCode(lang: string): boolean {
  return /^[a-z]{2,3}$/i.test(lang);
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    return await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

interface WikipediaPage {
  title?: string;
  extract?: string;
  extract_html?: string;
  content_urls?: { desktop?: { page?: string } };
}

function toSummary(page: WikipediaPage, language: string): WikipediaSummary | null {
  if (!page.title || !page.extract) return null;
  return {
    title: page.title,
    extract: page.extract,
    extractHtml: page.extract_html ?? null,
    pageUrl:
      page.content_urls?.desktop?.page ??
      `https://${language}.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
  };
}

export class HttpWikipediaClient implements WikipediaClient {
  async fetchSummary(input: { title: string; locale: string }): Promise<WikipediaSummary | null> {
    if (!input.title.trim()) return null;
    const language = isValidLanguageCode(input.locale) ? input.locale.toLowerCase() : 'en';
    const url = `https://${language}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(input.title)}`;
    try {
      const res = await fetchWithTimeout(url, DEFAULT_TIMEOUT_MS);
      if (!res.ok) return null;
      return toSummary((await res.json()) as WikipediaPage, language);
    } catch (err) {
      logger.warn('wikipedia_summary_error', {
        title: input.title,
        error: errorMessage(err),
      });
      return null;
    }
  }
}
