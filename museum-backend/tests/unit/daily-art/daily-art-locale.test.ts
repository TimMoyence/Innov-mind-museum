import { selectArtworkForDate } from '@modules/daily-art/useCase/getDailyArtwork.useCase';

import { artworks } from '@modules/daily-art/adapters/secondary/catalog/artworks.data';
import { SUPPORTED_LOCALES } from '@shared/i18n/locale';

import type { SupportedLocale } from '@shared/i18n/locale';

describe('selectArtworkForDate — locale-aware funFact (QA-08)', () => {
  const monaLisaDate = new Date('2026-01-30T12:00:00Z');

  it('returns the French funFact when locale is "fr"', () => {
    const dto = selectArtworkForDate(monaLisaDate, 'fr');
    expect(dto.title).toBe('La Joconde');
    expect(dto.funFact).toBe(artworks[0].funFact.fr);
    expect(dto.funFact).not.toBe(artworks[0].funFact.en);
    expect(typeof dto.funFact).toBe('string');
  });

  it('returns the English funFact when locale is "en"', () => {
    const dto = selectArtworkForDate(monaLisaDate, 'en');
    expect(dto.funFact).toBe(artworks[0].funFact.en);
  });

  it('flattens funFact to a plain string for every supported locale', () => {
    const funFacts = Object.entries(artworks[0].funFact) as [SupportedLocale, string][];
    expect(new Set(funFacts.map(([locale]) => locale))).toEqual(new Set(SUPPORTED_LOCALES));
    for (const [locale, funFact] of funFacts) {
      const dto = selectArtworkForDate(monaLisaDate, locale);
      expect(typeof dto.funFact).toBe('string');
      expect(dto.funFact).toBe(funFact);
    }
  });
});
