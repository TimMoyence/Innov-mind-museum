import {
  CREDIT_TIMEOUT_MS,
  THUMBNAIL_WIDTH_PX,
} from '@modules/chat/domain/ports/image-source.port';
import { wordCoverage } from '@modules/chat/useCase/image/image-scoring';

import { fetchMediaWiki, searchTitles } from './mediawiki-api';
import { commonsPageUrl, fetchCommonsCredit } from './wikimedia-commons.client';

import type {
  ImageSourceClient,
  ImageSourcePhoto,
  PhotoCredit,
} from '@modules/chat/domain/ports/image-source.port';

interface Text {
  value: string;
}

interface Claim<T> {
  rank: string;
  mainsnak: { datavalue?: { value: T } };
}

interface WikidataEntity {
  labels?: Record<string, Text>;
  aliases?: Record<string, Text[]>;
  descriptions?: Record<string, Text>;
  claims?: { P18?: Claim<string>[]; P170?: Claim<{ id: string }>[] };
  sitelinks?: Record<string, unknown>;
}

const FILE_PATH = 'https://commons.wikimedia.org/wiki/Special:FilePath';
const DISPLAYABLE = /\.(?:jpe?g|png|webp)$/i;

export class WikidataPhotoClient implements ImageSourceClient {
  constructor(private readonly timeoutMs = 3000) {}

  async searchPhotos(query: string, perPage = 5): Promise<ImageSourcePhoto[]> {
    const signal = AbortSignal.timeout(this.timeoutMs);
    const ids = await searchTitles(
      'wikidata',
      { srsearch: query, srlimit: String(perPage) },
      signal,
    );
    if (ids.length === 0) return [];

    const entities = Object.values(
      await fetchEntities(ids, 'labels|aliases|descriptions|claims|sitelinks', signal),
    );
    const named = await findNamedAuthors(entities, query, signal);
    const isByNamedAuthor = (entity: WikidataEntity) =>
      Number(authorIds(entity).some((id) => named.has(id)));
    return entities
      .toSorted((a, b) => isByNamedAuthor(b) - isByNamedAuthor(a) || notability(b) - notability(a))
      .flatMap(toPhoto);
  }

  async findCredit(url: string): Promise<PhotoCredit> {
    const file = decodeURIComponent(url.slice(FILE_PATH.length + 1));
    return await fetchCommonsCredit(`File:${file}`, AbortSignal.timeout(CREDIT_TIMEOUT_MS));
  }
}

async function fetchEntities(
  ids: string[],
  props: string,
  signal: AbortSignal,
): Promise<Record<string, WikidataEntity>> {
  const { entities } = await fetchMediaWiki<{ entities?: Record<string, WikidataEntity> }>(
    'wikidata',
    { action: 'wbgetentities', ids: ids.join('|'), props },
    signal,
  );
  return entities ?? {};
}

async function findNamedAuthors(
  works: WikidataEntity[],
  subject: string,
  signal: AbortSignal,
): Promise<Set<string>> {
  const ids = [...new Set(works.flatMap(authorIds))];
  if (ids.length === 0) return new Set();
  const authors = await fetchEntities(ids, 'labels|aliases', signal);
  return new Set(
    Object.entries(authors)
      .filter(([, author]) => namesOf(author).some((name) => wordCoverage(subject, name) === 1))
      .map(([id]) => id),
  );
}

function authorIds({ claims }: WikidataEntity): string[] {
  return (claims?.P170 ?? []).flatMap(({ mainsnak }) => mainsnak.datavalue?.value.id ?? []);
}

function namesOf({ labels, aliases }: WikidataEntity): string[] {
  return [...Object.values(labels ?? {}), ...Object.values(aliases ?? {}).flat()].map(
    ({ value }) => value,
  );
}

function notability({ sitelinks }: WikidataEntity): number {
  return Object.keys(sitelinks ?? {}).length;
}

function officialPhoto({ claims }: WikidataEntity): string | undefined {
  const photos = claims?.P18 ?? [];
  const official =
    photos.find(({ rank }) => rank === 'preferred') ?? photos.find(({ rank }) => rank === 'normal');
  return official?.mainsnak.datavalue?.value;
}

function toPhoto(entity: WikidataEntity): ImageSourcePhoto[] {
  const file = officialPhoto(entity);
  if (!file || !DISPLAYABLE.test(file)) return [];
  const url = `${FILE_PATH}/${encodeURIComponent(file)}`;
  const descriptions = Object.values(entity.descriptions ?? {}).map(({ value }) => value);
  return [
    {
      url,
      thumbnailUrl: `${url}?width=${String(THUMBNAIL_WIDTH_PX)}`,
      caption: [...namesOf(entity), ...descriptions].join(' '),
      photographerName: '',
      pageUrl: commonsPageUrl(file),
    },
  ];
}
