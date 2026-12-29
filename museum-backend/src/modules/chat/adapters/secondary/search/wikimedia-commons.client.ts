import { THUMBNAIL_WIDTH_PX } from '@modules/chat/domain/ports/image-source.port';

import { fetchMediaWiki, searchTitles } from './mediawiki-api';

import type {
  ImageSourceClient,
  ImageSourcePhoto,
} from '@modules/chat/domain/ports/image-source.port';

export class WikimediaCommonsClient implements ImageSourceClient {
  private readonly timeoutMs: number;

  constructor(timeoutMs = 3000) {
    this.timeoutMs = timeoutMs;
  }

  async searchPhotos(query: string, perPage = 5): Promise<ImageSourcePhoto[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
    }, this.timeoutMs);

    try {
      const titles = await searchTitles(
        'commons',
        {
          srsearch: trimmed,
          srnamespace: '6',
          srlimit: String(Math.min(Math.max(perPage, 1), 50)),
        },
        controller.signal,
      );
      if (titles.length === 0) return [];
      return await this.fetchImageInfo(titles, controller.signal);
    } finally {
      clearTimeout(timeout);
    }
  }

  private async fetchImageInfo(titles: string[], signal: AbortSignal): Promise<ImageSourcePhoto[]> {
    const data = await fetchMediaWiki<{
      query?: { pages?: Record<string, { title?: string } | null> };
    }>(
      'commons',
      {
        titles: titles.join('|'),
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|size',
        iiurlwidth: String(THUMBNAIL_WIDTH_PX),
      },
      signal,
    );
    const pages = data.query?.pages;
    if (!pages || typeof pages !== 'object') return [];
    const rankOf = (page: { title?: string } | null) => titles.indexOf(page?.title ?? '');
    return Object.values(pages)
      .sort((a, b) => rankOf(a) - rankOf(b))
      .map((page) => this.mapPage(page))
      .filter((p): p is ImageSourcePhoto => p !== null);
  }

  private mapPage(page: unknown): ImageSourcePhoto | null {
    const info = extractImageInfo(page);
    if (!info) return null;
    const meta = extractMeta(info);
    return {
      url: info.url,
      thumbnailUrl: info.thumbnailUrl,
      caption: buildCaption(meta, page),
      width: typeof info.width === 'number' ? info.width : 0,
      height: typeof info.height === 'number' ? info.height : 0,
      photographerName: pickPhotographer(meta),
    };
  }
}

interface ParsedImageInfo {
  url: string;
  thumbnailUrl: string;
  width?: number;
  height?: number;
  extmetadata?: Record<string, { value?: unknown }>;
}

function extractImageInfo(page: unknown): ParsedImageInfo | null {
  if (!page || typeof page !== 'object') return null;
  const p = page as Record<string, unknown>;
  const infos = p.imageinfo;
  if (!Array.isArray(infos) || infos.length === 0) return null;
  const info = infos[0] as Record<string, unknown>;
  const url = typeof info.url === 'string' ? info.url : null;
  if (!url) return null;
  const thumb = typeof info.thumburl === 'string' ? info.thumburl : url;
  return {
    url,
    thumbnailUrl: thumb,
    width: typeof info.width === 'number' ? info.width : undefined,
    height: typeof info.height === 'number' ? info.height : undefined,
    extmetadata:
      info.extmetadata && typeof info.extmetadata === 'object'
        ? (info.extmetadata as Record<string, { value?: unknown }>)
        : undefined,
  };
}

interface CommonsMeta {
  description: string;
  objectName: string;
  author: string;
  license: string;
}

function extractMeta(info: ParsedImageInfo): CommonsMeta {
  const meta = info.extmetadata ?? {};
  return {
    description: readMetaValue(meta.ImageDescription),
    objectName: readMetaValue(meta.ObjectName),
    author: readMetaValue(meta.Artist),
    license: readMetaValue(meta.LicenseShortName),
  };
}

function buildCaption(meta: CommonsMeta, page: unknown): string {
  const { title } = page as Record<string, unknown>;
  const fileName = typeof title === 'string' ? title.replace(/^File:/, '') : '';
  return [stripHtml(meta.description), stripHtml(meta.objectName), fileName]
    .filter(Boolean)
    .join(' ');
}

function pickPhotographer(meta: CommonsMeta): string {
  const author = stripHtml(meta.author);
  if (author) return author;
  const license = stripHtml(meta.license);
  return license ? `via ${license}` : 'Wikimedia Commons';
}

function readMetaValue(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const value = (field as { value?: unknown }).value;
  return typeof value === 'string' ? value : '';
}

function stripHtml(html: string): string {
  let text = '';
  let from = 0;
  for (let open = html.indexOf('<'); open !== -1; open = html.indexOf('<', from)) {
    const close = html.indexOf('>', open + 1);
    if (close === -1) break;
    if (close === open + 1) {
      text += html.slice(from, close);
      from = close;
      continue;
    }
    text += `${html.slice(from, open)} `;
    from = close + 1;
  }
  text += html.slice(from);
  return text.replace(/\s+/g, ' ').trim();
}
