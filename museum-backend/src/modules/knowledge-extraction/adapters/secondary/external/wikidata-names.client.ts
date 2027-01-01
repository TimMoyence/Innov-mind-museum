import { setTimeout } from 'node:timers/promises';

import { nameOf } from '@modules/knowledge-extraction/domain/web-page/names';
import { isSameArtist } from '@modules/knowledge-extraction/domain/web-page/same-fact';
import { creatorIds, fetchEntities, namesOfEntity, searchTitles } from '@shared/http/mediawiki-api';
import { SUPPORTED_LOCALES } from '@shared/i18n/locale';

import type {
  ArtworkNames,
  WorkNamesPort,
} from '@modules/knowledge-extraction/domain/ports/work-names.port';

const TIMEOUT_MS = 5_000;
const PAUSE_MS = 2_000;
const MAX_FOUND = 50;
const MAX_CREATORS = 50;
const HAS_CREATOR = 'haswbstatement:P170';
const IS_MUSEUM = `haswbstatement:${[
  'Q33506',
  'Q207694',
  'Q17431399',
  'Q3329412',
  'Q1007870',
  'Q2772772',
  'Q588140',
]
  .map((type) => `P31=${type}`)
  .join('|')}`;

const LANGUAGES = SUPPORTED_LOCALES.join('|');

const findNamed = async (
  text: string,
  filter: string,
  signal: AbortSignal,
): Promise<Map<string, string[]>> => {
  const name = nameOf(text);
  if (!name) return new Map();
  const words = text
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const ids = await searchTitles(
    'wikidata',
    { srsearch: `${words} ${filter}`, srlimit: String(MAX_FOUND), srnamespace: '0' },
    signal,
  );
  const found = await fetchEntities(ids, { props: 'labels|aliases', languages: LANGUAGES }, signal);
  return new Map(
    ids
      .map((id) => [id, namesOfEntity(new Map(Object.entries(found)).get(id) ?? {})] as const)
      .filter(([, texts]) => texts.some((known) => nameOf(known) === name)),
  );
};

const findArtworkNames = async (title: string, artist: string): Promise<ArtworkNames> => {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const named = await findNamed(title, HAS_CREATOR, signal);
  const artworks = await fetchEntities([...named.keys()], { props: 'claims' }, signal);
  const creators = new Map(
    Object.entries(artworks).map(([id, artwork]) => [id, creatorIds(artwork)]),
  );
  const people = new Map(
    Object.entries(
      await fetchEntities(
        [...new Set([...creators.values()].flat())].slice(0, MAX_CREATORS),
        { props: 'labels', languages: LANGUAGES },
        signal,
      ),
    ),
  );

  for (const [id, titles] of named) {
    const artists = (creators.get(id) ?? []).flatMap((creator) =>
      namesOfEntity(people.get(creator) ?? {}),
    );
    if (artists.some((known) => isSameArtist(known, artist))) return { titles, artists };
  }
  return { titles: [], artists: [] };
};

const findMuseumNames = async (museum: string): Promise<string[]> => {
  const named = [...(await findNamed(museum, IS_MUSEUM, AbortSignal.timeout(TIMEOUT_MS))).values()];
  return named.length === 1 ? named[0] : [];
};

export class WikidataNamesClient implements WorkNamesPort {
  constructor(private readonly pauseMs = PAUSE_MS) {}

  async ofArtwork(title: string, artist: string): Promise<ArtworkNames> {
    return await this.askAgainIfBusy(() => findArtworkNames(title, artist));
  }

  async ofMuseum(museum: string): Promise<string[]> {
    return await this.askAgainIfBusy(() => findMuseumNames(museum));
  }

  private async askAgainIfBusy<T>(ask: () => Promise<T>): Promise<T> {
    try {
      return await ask();
    } catch {
      await setTimeout(this.pauseMs);
      return await ask();
    }
  }
}
