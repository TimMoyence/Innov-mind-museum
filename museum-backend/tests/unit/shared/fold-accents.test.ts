import { foldAccents } from '@shared/utils/fold-accents';

describe('foldAccents', () => {
  it.each([
    ['Musée d’ORSAY', 'musee d’orsay'],
    ['Steinbrücke', 'steinbrucke'],
    ['', ''],
  ])('"%s" → "%s"', (text, expected) => {
    expect(foldAccents(text)).toBe(expected);
  });
});
