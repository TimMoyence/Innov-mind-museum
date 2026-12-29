import { THUMBNAIL_WIDTH_PX } from '@modules/chat/domain/ports/image-source.port';

import { fetchMediaWiki, searchTitles } from './mediawiki-api';

import type {
  ImageSourceClient,
  ImageSourcePhoto,
  PhotoCredit,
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
    const pages = await fetchPages(titles, signal);
    const rankOf = (page: { title?: string } | null) => titles.indexOf(page?.title ?? '');
    return pages
      .toSorted((a, b) => rankOf(a) - rankOf(b))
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
      ...toCredit(meta, page),
    };
  }
}

async function fetchPages(
  titles: string[],
  signal: AbortSignal,
): Promise<({ title?: string } | null)[]> {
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
  return Object.values(data.query?.pages ?? {});
}

export async function fetchCommonsCredit(title: string, signal: AbortSignal): Promise<PhotoCredit> {
  const [page] = await fetchPages([title], signal);
  const info = extractImageInfo(page);
  return info ? toCredit(extractMeta(info), page) : { photographerName: '' };
}

export function commonsPageUrl(title: string): string {
  return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title.replace(/^File:/, ''))}`;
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

function toCredit(meta: CommonsMeta, page: unknown): PhotoCredit {
  const { title } = page as { title?: unknown };
  const license = stripHtml(meta.license, HIDDEN);
  return {
    photographerName: stripHtml(meta.author, HIDDEN),
    ...(license ? { license } : {}),
    ...(typeof title === 'string' ? { pageUrl: commonsPageUrl(title) } : {}),
  };
}

function readMetaValue(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const value = (field as { value?: unknown }).value;
  return typeof value === 'string' ? value : '';
}

const HIDDEN = /^<(?!(?:img|br|hr|wbr|input)\b).*display:\s*none/is;
const ENTITY = /&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos|nbsp));/gi;
const NAMED_ENTITIES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', ' '],
]);
const MAX_CODE_POINT = 0x10ffff;

const isCharacter = (code: number): boolean =>
  code > 0 && code <= MAX_CODE_POINT && (code < 0xd800 || code > 0xdfff);

function decodeEntities(text: string): string {
  return text.replace(ENTITY, (entity, decimal?: string, hex?: string, name?: string) => {
    if (name) return NAMED_ENTITIES.get(name.toLowerCase()) ?? entity;
    const code = decimal ? Number.parseInt(decimal, 10) : Number.parseInt(hex ?? '', 16);
    return isCharacter(code) ? String.fromCodePoint(code) : entity;
  });
}

function endOfHidden(html: string, open: number, afterTag: number): number {
  const [name = ''] = html.slice(open + 1, afterTag).split(/[\s>]/, 1);
  const closing = html.indexOf(`</${name}`, afterTag);
  const end = closing === -1 ? -1 : html.indexOf('>', closing);
  return end === -1 ? html.length : end + 1;
}

function stripHtml(html: string, skipped?: RegExp): string {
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
    from = skipped?.test(html.slice(open, close)) ? endOfHidden(html, open, close + 1) : close + 1;
  }
  text += html.slice(from);
  return decodeEntities(text).replace(/\s+/g, ' ').trim();
}
