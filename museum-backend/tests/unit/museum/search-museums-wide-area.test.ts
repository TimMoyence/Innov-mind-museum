import { LOUVRE, ORSAY, osmMuseum, searchWith } from 'tests/helpers/museum/osm-search';

import type { BoundingBox } from '@modules/museum/domain/museum/museum.repository.interface';

const WORLD_SEEN: BoundingBox = [-69.6, -50.1, 69.4, 69.8];
const WHOLE_WORLD: BoundingBox = [-180, -90, 180, 90];

describe('CAR-1 · an area wider than 300 km only shows the museums of Musaium', () => {
  it.each<[string, BoundingBox]>([
    ['the world seen when the map opens', WORLD_SEEN],
    ['the whole world', WHOLE_WORLD],
  ])('CAR-1 · %s answers with the directory alone', async (_title, bbox) => {
    const { useCase, overpassSearch } = await searchWith({
      locals: [LOUVRE],
      osm: [osmMuseum('Rijksmuseum', 52.36, 4.885)],
    });

    const { museums, count } = await useCase.execute({ bbox });

    expect(museums.map(({ name, source }) => [name, source])).toEqual([['Louvre', 'local']]);
    expect(count).toBe(1);
    expect(overpassSearch).not.toHaveBeenCalled();
  });

  it('CAR-1 · an empty wide area answers with no museum', async () => {
    const { useCase, overpassSearch } = await searchWith({ osm: [osmMuseum('Prado', 40.4, -3.7)] });

    expect(await useCase.execute({ bbox: WORLD_SEEN })).toEqual({ museums: [], count: 0 });
    expect(overpassSearch).not.toHaveBeenCalled();
  });

  it('CAR-1 · the words typed still filter a wide area', async () => {
    const { useCase, overpassSearch } = await searchWith({ locals: [LOUVRE, ORSAY] });

    const { museums } = await useCase.execute({ bbox: WHOLE_WORLD, q: 'louvre' });

    expect(museums.map(({ name }) => name)).toEqual(['Louvre']);
    expect(overpassSearch).not.toHaveBeenCalled();
  });

  it.each<[string, BoundingBox]>([
    ['333.6 km high', [2, 46, 3, 49]],
    ['300.2 km high', [2, 46, 3, 48.7]],
    ['372 km wide', [0, 48, 5, 49]],
    ['300.6 km wide', [0, 48, 4.04, 49]],
    ['300.6 km wide in the southern hemisphere', [0, -49, 4.04, -48]],
    ['all around the earth along one parallel', [-180, 48, 180, 49]],
  ])('CAR-1 · %s does not ask OpenStreetMap', async (_title, bbox) => {
    const { useCase, overpassSearch } = await searchWith({});

    await useCase.execute({ bbox });

    expect(overpassSearch).not.toHaveBeenCalled();
  });

  it.each<[string, BoundingBox]>([
    ['222.4 km high', [2, 47, 3, 49]],
    ['299.1 km high', [2, 46, 3, 48.69]],
    ['299.8 km wide', [0, 48, 4.03, 49]],
    ['a cap around the pole', [-180, 89.6, 180, 90]],
  ])('CAR-1 · %s still asks OpenStreetMap once', async (_title, bbox) => {
    const { useCase, overpassSearch } = await searchWith({ osm: [osmMuseum('Found', 48, 2.5)] });

    const { museums } = await useCase.execute({ bbox });

    expect(overpassSearch.mock.calls).toEqual([[{ bbox }]]);
    expect(museums.map(({ name }) => name)).toEqual(['Found']);
  });
});
