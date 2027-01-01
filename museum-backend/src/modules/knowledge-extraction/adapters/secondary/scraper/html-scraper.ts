import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';

import { errorMessage } from '@shared/errors/error-message';
import { fetchPublic } from '@shared/http/public-fetch';
import { logger } from '@shared/logger/logger';

import type {
  ScrapedPage,
  ScraperPort,
} from '@modules/knowledge-extraction/domain/ports/scraper.port';

export interface HtmlScraperConfig {
  timeoutMs: number;
  maxContentBytes: number;
}

const ALLOWED_CONTENT_TYPES = ['text/html', 'application/xhtml+xml'];
const USER_AGENT = 'MusaiumBot/1.0 (+https://musaium.com; museum-knowledge-enrichment)';

type StreamedBodyResult = { ok: true; html: string } | { ok: false };

async function readBodyWithCap(
  response: Response,
  url: string,
  maxContentBytes: number,
): Promise<StreamedBodyResult> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxContentBytes) {
      logger.warn('scraper_payload_too_large', {
        url,
        contentLength: declared,
        maxContentBytes,
      });
      return { ok: false };
    }
  }

  const body = response.body;
  if (!body) {
    logger.warn('scraper_no_body', { url });
    return { ok: false };
  }
  const reader = body.getReader() as ReadableStreamDefaultReader<Uint8Array>;
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let bytesRead = 0;
  let html = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const value = chunk.value;
      bytesRead += value.byteLength;
      if (bytesRead > maxContentBytes) {
        logger.warn('scraper_payload_streamed_overflow', {
          url,
          bytesReadBeforeAbort: bytesRead,
          maxContentBytes,
        });
        await reader.cancel();
        return { ok: false };
      }
      html += decoder.decode(value, { stream: true });
    }
    html += decoder.decode();
  } catch (streamErr) {
    logger.warn('scraper_stream_error', {
      url,
      error: errorMessage(streamErr),
    });
    return { ok: false };
  }
  return { ok: true, html };
}

const collapseSpaces = (text: string): string => text.replace(/\s+/g, ' ').trim();

function readRawText(html: string): string {
  const { document } = parseHTML(html);
  for (const el of document.querySelectorAll('script, style, nav, footer, header')) {
    el.remove();
  }
  return collapseSpaces(document.body?.textContent ?? '');
}

export class HtmlScraper implements ScraperPort {
  constructor(private readonly config: HtmlScraperConfig) {}

  async scrape(url: string, signal?: AbortSignal): Promise<ScrapedPage | null> {
    if (!url.trim()) return null;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => {
        controller.abort();
      }, this.config.timeoutMs);

      if (signal) {
        signal.addEventListener(
          'abort',
          () => {
            controller.abort();
          },
          { once: true },
        );
      }

      try {
        const outcome = await fetchPublic(url, {
          headers: { 'User-Agent': USER_AGENT },
          signal: controller.signal,
        });

        if (outcome.blocked) {
          logger.warn('scraper_ssrf_blocked', {
            url,
            reason: outcome.reason,
            ip: outcome.address,
          });
          return null;
        }

        const { response, finalUrl } = outcome;

        if (!response.ok) {
          logger.warn('scraper_http_error', { url, status: response.status });
          return null;
        }

        const contentType = response.headers.get('content-type') ?? '';
        if (!ALLOWED_CONTENT_TYPES.some((ct) => contentType.includes(ct))) {
          logger.info('scraper_skip_non_html', { url, contentType });
          return null;
        }

        const bodyResult = await readBodyWithCap(response, url, this.config.maxContentBytes);
        if (!bodyResult.ok) return null;
        return this.extractContent(finalUrl, bodyResult.html);
      } finally {
        clearTimeout(timeout);
        controller.abort();
      }
    } catch (err) {
      logger.warn('scraper_exception', {
        url,
        error: errorMessage(err),
      });
      return null;
    }
  }

  private extractContent(url: string, html: string): ScrapedPage | null {
    const { document } = parseHTML(html);
    const article = new Readability(document.cloneNode(true)).parse();
    const textContent = article?.textContent
      ? collapseSpaces(article.textContent)
      : readRawText(html);
    return textContent ? { url, textContent } : null;
  }
}
