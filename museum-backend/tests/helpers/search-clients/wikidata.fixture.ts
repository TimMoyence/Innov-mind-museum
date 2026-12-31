interface EntitySetup {
  label: string;
  aliases?: string[];
  description?: string;
  photos?: { file: string; rank?: string }[];
  authors?: string[];
  sites?: number;
}

export const makeWikidataEntity = ({
  label,
  aliases = [],
  description = '',
  photos = [],
  authors = [],
  sites = 0,
}: EntitySetup) => ({
  labels: { fr: { value: label } },
  aliases: { fr: aliases.map((value) => ({ value })) },
  descriptions: { fr: { value: description } },
  claims: {
    P18: photos.map(({ file, rank = 'normal' }) => ({
      rank,
      mainsnak: { datavalue: { value: file } },
    })),
    P170: authors.map((id) => ({ rank: 'normal', mainsnak: { datavalue: { value: { id } } } })),
  },
  sitelinks: Object.fromEntries(
    Array.from({ length: sites }, (_, index) => [`wiki${String(index)}`, {}]),
  ),
});

type Entities = Record<string, ReturnType<typeof makeWikidataEntity>>;

export const makeJsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const makeWikidataFetch = (found: Entities, others: Entities = {}) =>
  jest.fn((url: string) => {
    const { searchParams } = new URL(url);
    if (searchParams.get('list') === 'search') {
      const search = Object.keys(found).map((title) => ({ title }));
      return Promise.resolve(makeJsonResponse({ query: { search } }));
    }
    const ids = (searchParams.get('ids') ?? '').split('|');
    const asked = Object.entries({ ...found, ...others }).filter(([id]) => ids.includes(id));
    return Promise.resolve(makeJsonResponse({ entities: Object.fromEntries(asked) }));
  });
