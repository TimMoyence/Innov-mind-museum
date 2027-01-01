import {
  CREDIT_TIMEOUT_MS,
  THUMBNAIL_WIDTH_PX,
} from '@modules/chat/domain/ports/image-source.port';
import { wordCoverage } from '@modules/chat/useCase/image/image-scoring';
import { creatorIds, fetchEntities, namesOfEntity, searchTitles } from '@shared/http/mediawiki-api';

import { commonsPageUrl, fetchCommonsCredit } from './wikimedia-commons.client';

import type {
  ImageSourceClient,
  ImageSourcePhoto,
  PhotoCredit,
} from '@modules/chat/domain/ports/image-source.port';
import type { NamedEntity } from '@shared/http/mediawiki-api';

interface WikidataEntity extends NamedEntity {
  descriptions?: Record<string, { value: string }>;
  claims?: NamedEntity['claims'] & {
    P18?: { rank: string; mainsnak: { datavalue?: { value: string } } }[];
  };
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
      await fetchEntities<WikidataEntity>(
        ids,
        { props: 'labels|aliases|descriptions|claims|sitelinks' },
        signal,
      ),
    );
    const named = await findNamedAuthors(entities, query, signal);
    const isByNamedAuthor = (entity: WikidataEntity) =>
      Number(creatorIds(entity).some((id) => named.has(id)));
    return entities
      .toSorted((a, b) => isByNamedAuthor(b) - isByNamedAuthor(a) || notability(b) - notability(a))
      .flatMap(toPhoto);
  }

  async findCredit(url: string): Promise<PhotoCredit> {
    const file = decodeURIComponent(url.slice(FILE_PATH.length + 1));
    return await fetchCommonsCredit(`File:${file}`, AbortSignal.timeout(CREDIT_TIMEOUT_MS));
  }
}

async function findNamedAuthors(
  works: WikidataEntity[],
  subject: string,
  signal: AbortSignal,
): Promise<Set<string>> {
  const ids = [...new Set(works.flatMap(creatorIds))];
  const authors = await fetchEntities(ids, { props: 'labels|aliases' }, signal);
  return new Set(
    Object.entries(authors)
      .filter(([, author]) =>
        namesOfEntity(author).some((name) => wordCoverage(subject, name) === 1),
      )
      .map(([id]) => id),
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
      caption: [...namesOfEntity(entity), ...descriptions].join(' '),
      photographerName: '',
      pageUrl: commonsPageUrl(file),
    },
  ];
}
