import { photoCredit } from '@/features/chat/application/chatSessionLogic.pure';

describe('photoCredit', () => {
  it.each([
    [{ attribution: 'Chabe01', license: 'CC BY-SA 4.0' }, 'Chabe01 · CC BY-SA 4.0'],
    [{ attribution: 'Chabe01' }, 'Chabe01'],
    [{ license: 'CC0', source: 'commons' as const }, 'CC0'],
    [{ source: 'wikidata' as const }, 'Wikimedia Commons'],
    [{ source: 'commons' as const, attribution: null }, 'Wikimedia Commons'],
    [{ source: 'musaium' as const }, 'Musaium'],
    [{ source: 'unsplash' as const }, null],
    [{}, null],
  ])('%j → %s', (image, credit) => {
    expect(photoCredit(image)).toBe(credit);
  });
});
