import express from 'express';
import request from 'supertest';

import { MusaiumCatalogueClient } from '@modules/chat/adapters/secondary/search/musaium-catalogue.client';
import { createDailyArtRouter, selectArtworkForDate } from '@modules/daily-art';
import { SUPPORTED_LOCALES } from '@shared/i18n/locale';

import type { SupportedLocale } from '@shared/i18n/locale';

const DAY = { monaLisa: 30, pearl: 2, scream: 3, waterLilies: 4, kiss: 5, milo: 16, olympia: 18 };

const cardOn = (day: number, locale: SupportedLocale) =>
  selectArtworkForDate(new Date(2027, 0, day, 12), locale);

const staleCache = {
  get: () => Promise.resolve({ title: 'The Kiss', artist: 'Gustav Klimt' }),
  set: () => Promise.resolve(),
};

const klimtDay = (query: string, headers: Record<string, string> = {}) => {
  const app = express();
  app.use(Reflect.apply(createDailyArtRouter, undefined, [staleCache]));
  return request(app).get(`/${query}`).set(headers);
};

describe("FIN-2 · la carte de l'œuvre du jour parle la langue du visiteur", () => {
  beforeAll(() => {
    jest.useFakeTimers({
      now: new Date(2027, 0, DAY.kiss, 12),
      doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'setInterval', 'setTimeout'],
    });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it.each([
    [DAY.kiss, 'fr', 'Le Baiser', 'Gustav Klimt', '1907-1908', 'Belvédère, Vienne'],
    [DAY.kiss, 'en', 'The Kiss', 'Gustav Klimt', '1907-1908', 'Belvedere, Vienna'],
    [DAY.kiss, 'de', 'Der Kuss', 'Gustav Klimt', '1907-1908', 'Belvedere, Wien'],
    [
      DAY.pearl,
      'fr',
      'La Jeune Fille à la perle',
      'Johannes Vermeer',
      'vers 1665',
      'Mauritshuis, La Haye',
    ],
    [
      DAY.pearl,
      'de',
      'Das Mädchen mit dem Perlenohrring',
      'Johannes Vermeer',
      'um 1665',
      'Mauritshuis, Den Haag',
    ],
    [
      DAY.pearl,
      'en',
      'Girl with a Pearl Earring',
      'Johannes Vermeer',
      'c. 1665',
      'Mauritshuis, The Hague',
    ],
    [DAY.monaLisa, 'fr', 'La Joconde', 'Léonard de Vinci', 'vers 1503-1519', 'Louvre, Paris'],
    [DAY.monaLisa, 'es', 'La Mona Lisa', 'Leonardo da Vinci', 'hacia 1503-1519', 'Louvre, París'],
    [DAY.olympia, 'fr', 'Olympia', 'Édouard Manet', '1863', "Musée d'Orsay, Paris"],
    [DAY.olympia, 'en', 'Olympia', 'Édouard Manet', '1863', "Musée d'Orsay, Paris"],
    [DAY.olympia, 'de', 'Olympia', 'Édouard Manet', '1863', "Musée d'Orsay, Paris"],
    [DAY.olympia, 'es', 'Olympia', 'Édouard Manet', '1863', 'Museo de Orsay, París'],
    [DAY.olympia, 'it', 'Olympia', 'Édouard Manet', '1863', "Museo d'Orsay, Parigi"],
    [DAY.waterLilies, 'fr', 'Les Nymphéas', 'Claude Monet', '1906', 'Art Institute of Chicago'],
    [DAY.scream, 'fr', 'Le Cri', 'Edvard Munch', '1893', 'Musée national, Oslo'],
    [DAY.scream, 'en', 'The Scream', 'Edvard Munch', '1893', 'National Museum, Oslo'],
  ] as const)('jour %s en %s → %s', (day, locale, title, artist, year, museum) => {
    expect(cardOn(day, locale)).toMatchObject({ title, artist, year, museum });
  });

  it('date la Vénus de Milo avant notre ère, en français', () => {
    expect(cardOn(DAY.milo, 'fr').year).toBe('vers 130-100 av. J.-C.');
  });

  it.each(SUPPORTED_LOCALES)('rend 30 cartes de 7 textes en %s', (locale) => {
    const cards = Array.from({ length: 30 }, (_, day) => cardOn(day + 1, locale));
    const texts = cards.flatMap((card) => Object.values(card));
    expect(texts).toHaveLength(210);
    for (const text of texts) expect(text).toEqual(expect.stringMatching(/\S/));
    const shown = cards.flatMap(({ title, artist, year, museum }) => [title, artist, year, museum]);
    expect(shown.join(' | ')).not.toMatch(/Musee|Edouard|Eugene|Dejeuner|Velazquez/);
  });

  it.each(SUPPORTED_LOCALES.filter((locale) => locale !== 'en'))(
    'ne garde aucune date à l’anglaise en %s',
    (locale) => {
      const years = Array.from({ length: 30 }, (_, day) => cardOn(day + 1, locale).year);
      expect(years.filter((year) => /\bc\. |\bBC\b/.test(year))).toEqual([]);
    },
  );

  it.each([
    ['?locale=fr', {}, 'Le Baiser'],
    ['?locale=fr-FR', {}, 'Le Baiser'],
    ['?locale=xx', {}, 'The Kiss'],
    ['', { 'Accept-Language': 'de-DE' }, 'Der Kuss'],
  ])(
    'GET %s %o → %s, même si un ancien titre est en cache',
    async (query, headers: Record<string, string>, title) => {
      const res = await klimtDay(query, headers);
      expect(res.status).toBe(200);
      expect(res.body.artwork.title).toBe(title);
      expect(Object.keys(res.body.artwork)).toHaveLength(7);
    },
  );

  it.each([
    ['The Kiss', 'The Kiss, Gustav Klimt, Belvedere, Vienna'],
    ['Water Lilies', 'Water Lilies, Claude Monet, Art Institute of Chicago'],
  ])("la recherche d'image « %s » garde sa légende anglaise", async (query, caption) => {
    const [photo] = await new MusaiumCatalogueClient().searchPhotos(query);
    expect(photo.caption).toBe(caption);
  });
});
