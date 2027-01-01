import {
  ARTISTS,
  MUSEUMS,
  circa,
  dated,
} from '@modules/daily-art/adapters/secondary/catalog/artwork-labels';
import { SUPPORTED_LOCALES } from '@shared/i18n/locale';

describe("libellés de l'œuvre du jour", () => {
  it('écrit une date approchée comme le lecteur la dit', () => {
    expect(circa('1665')).toEqual({
      en: 'c. 1665',
      fr: 'vers 1665',
      es: 'hacia 1665',
      de: 'um 1665',
      it: 'circa 1665',
      ja: '1665年頃',
      zh: '约1665年',
      ar: 'حوالي 1665',
    });
  });

  it('garde une date exacte, avec 年 en japonais et en chinois', () => {
    expect(dated('1501-1504')).toMatchObject({
      fr: '1501-1504',
      ar: '1501-1504',
      ja: '1501-1504年',
      zh: '1501-1504年',
    });
  });

  it('nomme chaque artiste et chaque musée dans les 8 langues', () => {
    for (const label of [...Object.values(ARTISTS), ...Object.values(MUSEUMS)]) {
      expect(new Set(Object.keys(label))).toEqual(new Set(SUPPORTED_LOCALES));
      expect(label.ja).not.toBe(label.en);
    }
  });
});
