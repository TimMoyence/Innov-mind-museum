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
