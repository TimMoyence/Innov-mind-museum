import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import { Readability } from '@mozilla/readability';
import ipaddr from 'ipaddr.js';
import { parseHTML } from 'linkedom';
import { Agent } from 'undici';

import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { nonEmpty } from '@shared/utils/defaults';

import type {
  ScrapedPage,
  ScraperPort,
} from '@modules/knowledge-extraction/domain/ports/scraper.port';

export interface HtmlScraperConfig {
  timeoutMs: number;
  maxContentBytes: number;
}

const ALLOWED_CONTENT_TYPES = ['text/html', 'application/xhtml+xml'];
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const USER_AGENT = 'MusaiumBot/1.0 (+https://musaium.com; museum-knowledge-enrichment)';
const MAX_REDIRECTS = 5;

const BLOCKED_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata.goog',
  'metadata.azure.com',
  'metadata.packet.net',
  'instance-data',
]);

const IPV4_COMPATIBLE = ipaddr.IPv6.parseCIDR('::/96');

function isInternal(address: string): boolean {
  const ip = ipaddr.process(address);
  return ip.range() !== 'unicast' || (ip instanceof ipaddr.IPv6 && ip.match(IPV4_COMPATIBLE));
}

type HostnameCheck =
  | { ok: true; addresses: string[] }
  | {
      ok: false;
      reason: 'blocked_hostname' | 'private_ip' | 'dns_resolution_failed';
      address?: string;
    };

async function validateHostname(rawHostname: string): Promise<HostnameCheck> {
  const hostname = rawHostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(hostname)) {
    return { ok: false, reason: 'blocked_hostname' };
  }
  let addresses = [hostname];
  if (!isIP(hostname)) {
    try {
      addresses = (await lookup(hostname, { all: true })).map(({ address }) => address);
    } catch {
      return { ok: false, reason: 'dns_resolution_failed' };
    }
  }
  const internal = addresses.find(isInternal);
  return internal === undefined
    ? { ok: true, addresses }
    : { ok: false, reason: 'private_ip', address: internal };
}

const pinnedTo = (addresses: string[]): Agent =>
  new Agent({
    connect: {
      lookup: (_hostname, options, callback) => {
        const verified = addresses.map((address) => ({ address, family: isIP(address) }));
        if (options.all) callback(null, verified);
        else callback(null, verified[0].address, verified[0].family);
      },
    },
  });

async function drainResponseBody(response: Response): Promise<void> {
  try {
    await response.arrayBuffer();
  } catch {}
}

type RedirectOutcome =
  | { blocked: true; reason: string; hop: number }
  | { blocked: false; response: Response; finalUrl: string };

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

async function fetchWithSafeRedirects(
  initialUrl: string,
  initialAddresses: string[],
  init: RequestInit,
): Promise<RedirectOutcome> {
  let currentUrl = initialUrl;
  let addresses = initialAddresses;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const dispatcher = pinnedTo(addresses);
    let response: Response;
    try {
      response = await fetch(currentUrl, {
        ...init,
        redirect: 'manual',
        dispatcher: dispatcher as unknown as RequestInit['dispatcher'],
      });
    } finally {
      void dispatcher.close();
    }
    const isRedirect =
      response.status >= 300 && response.status < 400 && response.headers.has('location');
    if (!isRedirect) {
      return { blocked: false, response, finalUrl: currentUrl };
    }
    if (hop === MAX_REDIRECTS) {
      await drainResponseBody(response);
      return { blocked: true, reason: 'too_many_redirects', hop };
    }
    const locationHeader = response.headers.get('location') ?? '';
    let nextUrl: URL;
    try {
      nextUrl = new URL(locationHeader, currentUrl);
    } catch {
      await drainResponseBody(response);
      return { blocked: true, reason: 'invalid_redirect_url', hop };
    }
    if (!ALLOWED_PROTOCOLS.has(nextUrl.protocol)) {
      await drainResponseBody(response);
      return { blocked: true, reason: 'redirect_disallowed_protocol', hop };
    }
    const check = await validateHostname(nextUrl.hostname);
    if (!check.ok) {
      await drainResponseBody(response);
      return { blocked: true, reason: `redirect_${check.reason}`, hop };
    }
    await drainResponseBody(response);
    currentUrl = nextUrl.href;
    addresses = check.addresses;
  }
  return { blocked: true, reason: 'too_many_redirects', hop: MAX_REDIRECTS };
}

export class HtmlScraper implements ScraperPort {
  constructor(private readonly config: HtmlScraperConfig) {}

  private async validateUrl(url: string): Promise<string[] | null> {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      logger.warn('scraper_ssrf_blocked', { url, reason: 'invalid_url' });
      return null;
    }

    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      logger.warn('scraper_ssrf_blocked', {
        url,
        reason: 'disallowed_protocol',
        protocol: parsed.protocol,
      });
      return null;
    }

    const check = await validateHostname(parsed.hostname);
    if (!check.ok) {
      logger.warn('scraper_ssrf_blocked', {
        url,
        reason: check.reason,
        ip: check.address,
      });
      return null;
    }
    return check.addresses;
  }

  async scrape(url: string, signal?: AbortSignal): Promise<ScrapedPage | null> {
    if (!url.trim()) return null;

    try {
      const addresses = await this.validateUrl(url);
      if (!addresses) return null;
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
        const outcome = await fetchWithSafeRedirects(url, addresses, {
          headers: { 'User-Agent': USER_AGENT },
          signal: controller.signal,
        });

        if (outcome.blocked) {
          logger.warn('scraper_ssrf_blocked', {
            url,
            reason: outcome.reason,
            hop: outcome.hop,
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
    const clone = document.cloneNode(true);
    const reader = new Readability(clone);
    const article = reader.parse();

    if (!article?.textContent) {
      const { document: fallbackDoc } = parseHTML(html);
      for (const el of fallbackDoc.querySelectorAll('script, style, nav, footer, header')) {
        el.remove();
      }
      const text = (fallbackDoc.body?.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!text) return null;

      const truncated = text.slice(0, this.config.maxContentBytes);
      const title = nonEmpty(fallbackDoc.querySelector('title')?.textContent?.trim()) ?? url;
      return {
        url,
        title,
        textContent: truncated,
        contentHash: createHash('sha256').update(truncated).digest('hex').slice(0, 16),
      };
    }

    const textContent = article.textContent
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, this.config.maxContentBytes);

    return {
      url,
      title: nonEmpty(article.title) ?? url,
      textContent,
      contentHash: createHash('sha256').update(textContent).digest('hex').slice(0, 16),
    };
  }
}
