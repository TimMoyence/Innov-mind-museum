const HOSTS = { commons: 'commons.wikimedia.org', wikidata: 'www.wikidata.org' } as const;
const USER_AGENT = 'Musaium/1.0 (https://musaium.com; contact@musaium.com)';

export async function fetchMediaWiki<T>(
  wiki: keyof typeof HOSTS,
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<T> {
  const search = new URLSearchParams({ action: 'query', format: 'json', origin: '*', ...params });
  const res = await fetch(`https://${HOSTS[wiki]}/w/api.php?${search.toString()}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal,
  });
  if (!res.ok) throw new Error(`${wiki}_http_${String(res.status)}`);
  const data = (await res.json()) as T & { error?: { code?: unknown } };
  if (data.error !== undefined) throw new Error(`${wiki}_api_${String(data.error.code)}`);
  return data;
}

export async function searchTitles(
  wiki: keyof typeof HOSTS,
  params: { srsearch: string; srlimit: string; srnamespace?: string },
  signal: AbortSignal,
): Promise<string[]> {
  const data = await fetchMediaWiki<{ query?: { search?: { title?: unknown }[] } }>(
    wiki,
    { list: 'search', ...params },
    signal,
  );
  const rows = data.query?.search;
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => row.title).filter((title) => typeof title === 'string');
}

interface Text {
  value: string;
}

export interface NamedEntity {
  labels?: Record<string, Text>;
  aliases?: Record<string, Text[]>;
  claims?: { P170?: { mainsnak: { datavalue?: { value: { id: string } } } }[] };
}

export async function fetchEntities<T extends NamedEntity>(
  ids: readonly string[],
  params: { props: string; languages?: string },
  signal: AbortSignal,
): Promise<Record<string, T>> {
  if (ids.length === 0) return {};
  const { entities } = await fetchMediaWiki<{ entities?: Record<string, T> }>(
    'wikidata',
    { action: 'wbgetentities', ids: ids.join('|'), ...params },
    signal,
  );
  return entities ?? {};
}

export const namesOfEntity = ({ labels, aliases }: NamedEntity): string[] =>
  [...Object.values(labels ?? {}), ...Object.values(aliases ?? {}).flat()].map(
    ({ value }) => value,
  );

export const creatorIds = ({ claims }: NamedEntity): string[] =>
  (claims?.P170 ?? []).flatMap(({ mainsnak }) => mainsnak.datavalue?.value.id ?? []);
