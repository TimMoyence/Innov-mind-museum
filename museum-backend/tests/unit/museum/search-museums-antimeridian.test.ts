import { searchMuseumsQuerySchema } from '@modules/museum/adapters/primary/http/schemas/museum.schemas';
import {
  LOUVRE,
  osmMuseum,
  SAN_FRANCISCO,
  searchWith,
  TOKYO,
} from 'tests/helpers/museum/osm-search';

import type { BoundingBox } from '@modules/museum/domain/museum/museum.repository.interface';

const isAccepted = (bbox: string): boolean => searchMuseumsQuerySchema.safeParse({ bbox }).success;

describe('CAR-4 · an area across the 180th meridian is searched, never refused', () => {
  it.each<[string, BoundingBox, string[]]>([
    ['a world map centred on California', [-191.5, -30, -52.5, 70], ['San Francisco']],
    ['the Pacific', [-221, 30, -120, 40], ['San Francisco', 'Tokyo']],
    ['from Japan to France', [-260.2, -60, 16.2, 80], ['Louvre', 'San Francisco', 'Tokyo']],
    ['more than a whole turn', [-200, -60, 200, 80], ['Louvre', 'San Francisco', 'Tokyo']],
    ['Japan, one turn to the west', [-225, 30, -215, 40], ['Tokyo']],
    ['Japan to California, to the east', [130, 30, 245, 40], ['San Francisco', 'Tokyo']],
  ])('CAR-4 · %s shows the museums it covers, once each', async (_title, bbox, expected) => {
    const { useCase, overpassSearch } = await searchWith({
      locals: [LOUVRE, TOKYO, SAN_FRANCISCO],
    });

    const { museums } = await useCase.execute({ bbox });

    expect(isAccepted(bbox.join(','))).toBe(true);
    expect(museums).toHaveLength(expected.length);
    expect(museums.map(({ name }) => name)).toEqual(expect.arrayContaining(expected));
    expect(overpassSearch).not.toHaveBeenCalled();
  });

  it('CAR-4 · a wide area is measured whole, not piece by piece', async () => {
    const { useCase, overpassSearch } = await searchWith({});

    await useCase.execute({ bbox: [178, 48, 183, 49] });

    expect(isAccepted('178,48,183,49')).toBe(true);
    expect(overpassSearch).not.toHaveBeenCalled();
  });

  it('CAR-4 · a small area asks OpenStreetMap on each side, then merges the two answers', async () => {
    const { useCase, overpassSearch } = await searchWith({
      osm: ([minLng]) => [
        minLng > 0
          ? osmMuseum('AlphaCenter', -16.8, 179.9998)
          : osmMuseum('BetaGallery', -16.8, -179.9998),
      ],
    });

    const { museums } = await useCase.execute({ bbox: [179, -17, 181, -16] });

    expect(overpassSearch.mock.calls).toEqual([
      [{ bbox: [179, -17, 180, -16] }],
      [{ bbox: [-180, -17, -179, -16] }],
    ]);
    expect(museums).toHaveLength(1);
  });

  it.each(['-361,0,10,10', '0,0,361,10', '0,-91,10,10', '0,0,10,91', '10,0,10,10', '1,2,3'])(
    'CAR-4 · %s is still refused',
    (bbox) => {
      expect(isAccepted(bbox)).toBe(false);
    },
  );
});
