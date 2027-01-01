export interface WikidataEntity {
  id: string;
  names: Record<string, string[]>;
  creators?: string[];
  types?: string[];
}

const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

const matches = ({ creators = [], types = [] }: WikidataEntity, filter: string): boolean => {
  const wanted = filter.split('|').map((statement) => statement.split('='));
  return wanted.some(([property, value]) => {
    const values = property === 'P170' ? creators : types;
    return value ? values.includes(value) : values.length > 0;
  });
};

const describeEntity = ({ id, names, creators = [], types = [] }: WikidataEntity) => ({
  id,
  labels: Object.fromEntries(
    Object.entries(names).map(([language, [value]]) => [language, { language, value }]),
  ),
  aliases: Object.fromEntries(
    Object.entries(names).map(([language, [, ...others]]) => [
      language,
      others.map((value) => ({ language, value })),
    ]),
  ),
  claims: { P170: creators.map(claim), P31: types.map(claim) },
});

export class FakeWikidata {
  private entities: WikidataEntity[] = [];
  private refusals = 0;

  reset(): void {
    this.entities = [];
    this.refusals = 0;
  }

  knows(...entities: WikidataEntity[]): void {
    this.entities.push(...entities);
  }

  goesDown(requests = Infinity): void {
    this.refusals = requests;
  }

  answer(url: string): Response {
    if (this.refusals > 0) {
      this.refusals -= 1;
      return new Response('', { status: 503 });
    }
    const { searchParams } = new URL(url);
    if (searchParams.get('action') === 'query') {
      const [term, filter = ''] = (searchParams.get('srsearch') ?? '').split(' haswbstatement:');
      const words = term.toLowerCase().split(' ');
      const found = this.entities
        .filter((entity) => matches(entity, filter))
        .filter(({ names }) => {
          const known = Object.values(names).flat().join(' ').toLowerCase();
          return words.every((word) => known.includes(word));
        });
      return json({ query: { search: found.map(({ id }) => ({ title: id })) } });
    }
    const ids = (searchParams.get('ids') ?? '').split('|');
    const asked = this.entities.filter(({ id }) => ids.includes(id));
    return json({
      entities: Object.fromEntries(asked.map((entity) => [entity.id, describeEntity(entity)])),
    });
  }
}

const VAN_EYCK: WikidataEntity = {
  id: 'Q102272',
  names: { en: ['Jan van Eyck'], fr: ['Jan van Eyck'], ja: ['ヤン・ファン・エイク'] },
};

export const ARNOLFINI: WikidataEntity[] = [
  {
    id: 'Q220859',
    names: {
      en: ['Arnolfini Portrait', 'The Arnolfini Portrait', 'The Arnolfini Wedding'],
      fr: ['Les Époux Arnolfini', 'Portrait des époux Arnolfini'],
      ja: ['アルノルフィーニ夫妻像'],
    },
    creators: ['Q102272'],
  },
  VAN_EYCK,
];

export const LOUVRE_MUSEUM: WikidataEntity = {
  id: 'Q19675',
  names: {
    en: ['Louvre', 'The Louvre', 'Louvre Museum'],
    fr: ['Musée du Louvre'],
    ja: ['ルーヴル美術館'],
  },
  types: ['Q207694', 'Q17431399'],
};
