import { redirectSystemPath } from '@/app/+native-intent';

describe('FICHE-LIEN-1 · une fiche de musée ouverte par un lien extérieur', () => {
  it.each([
    'id=1&website=https://evil.example&phone=0899',
    'name=Louvre&description=Appelez+le+0899',
    'id=-4&imageUrl=https://evil.example/x.png',
  ])('ne garde rien de ce que le lien prétend : %s', (query) => {
    expect(
      redirectSystemPath({ path: `musaium:///(stack)/museum-detail?${query}`, initial: false }),
    ).toBe('musaium:///(stack)/museum-detail');
  });
});
