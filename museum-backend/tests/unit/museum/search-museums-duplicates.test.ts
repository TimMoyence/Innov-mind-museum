import { METERS_PER_DEGREE, osmMuseum, searchWith } from 'tests/helpers/museum/osm-search';

import type { BoundingBox } from '@modules/museum/domain/museum/museum.repository.interface';
import type { OverpassMuseumResult } from '@shared/http/overpass.client';

const LYON = { latitude: 45.767, longitude: 4.8336 };
const AROUND_LYON: BoundingBox = [4, 45, 6, 47];

const north = (name: string, meters: number, address: string | null = null) =>
  osmMuseum(name, LYON.latitude + meters / METERS_PER_DEGREE, LYON.longitude, address);

const namesIn = async (osm: OverpassMuseumResult[], bbox = AROUND_LYON): Promise<string[]> => {
  const { useCase } = await searchWith({ osm });
  const { museums } = await useCase.execute({ bbox });
  return museums.map(({ name }) => name);
};

describe('CAR-2 · two OpenStreetMap entries are one museum only when they are neighbours', () => {
  it.each<[string, OverpassMuseumResult[], number]>([
    [
      'the same name 30 km apart',
      [north('Musée des Beaux-Arts', 0), north('Musée des Beaux-Arts', 30_000)],
      2,
    ],
    ['the same name 400 m apart', [north('Musée du Louvre', 0), north('Musée du Louvre', 400)], 1],
    ['the same name 600 m apart', [north('Musée du Louvre', 0), north('Musée du Louvre', 600)], 2],
    ['two names 300 m apart', [north('AlphaCenter', 0), north('BetaGallery', 300)], 2],
    ['two names 50 m apart', [north('AlphaCenter', 0), north('BetaGallery', 50)], 1],
    [
      'a chain received out of order',
      [north('AlphaCenter', 0), north('Zephyr', 160), north('BetaGallery', 80)],
      1,
    ],
  ])('CAR-2 · %s', async (_title, osm, expected) => {
    expect(await namesIn(osm)).toHaveLength(expected);
  });

  it.each<[string, OverpassMuseumResult[], BoundingBox]>([
    [
      '80 m apart from east to west at 60° north',
      [
        osmMuseum('AlphaCenter', 60, 10),
        osmMuseum('BetaGallery', 60, 10 + 80 / (METERS_PER_DEGREE / 2)),
      ],
      [9, 59.5, 11, 60.5],
    ],
    [
      '399.5 m apart from east to west in Svalbard',
      [osmMuseum('Svalbard Museum', 78.22, 15.65), osmMuseum('Svalbard Museum', 78.22, 15.6676)],
      [15, 78, 16, 79],
    ],
  ])('CAR-2 · %s is one museum', async (_title, osm, bbox) => {
    expect(await namesIn(osm, bbox)).toHaveLength(1);
  });

  it('CAR-2 · two entries on each side of the 180th meridian are one museum', async () => {
    const { useCase } = await searchWith({
      osm: [osmMuseum('AlphaCenter', -16.8, 179.9998), osmMuseum('BetaGallery', -16.8, -179.9998)],
    });

    const { count } = await useCase.execute({ lat: -16.8, lng: 179.9998, radiusMeters: 5_000 });

    expect(count).toBe(1);
  });

  it('CAR-2 · on a perfect tie the first entry received is kept', async () => {
    expect(await namesIn([north('Musée AA', 0), north('Musée BB', 50)])).toEqual(['Musée AA']);
  });

  it('CAR-2 · the entry kept is the one compared with Musaium', async () => {
    const { useCase } = await searchWith({
      locals: [{ name: 'Musée du Louvre', slug: 'louvre', ...LYON }],
      osm: [north('Musée du Louvre', 400), north('Musée du Louvre', 800, 'Rue de Rivoli')],
    });

    const { museums } = await useCase.execute({ bbox: AROUND_LYON });

    expect(museums).toHaveLength(2);
    expect(museums.find(({ source }) => source === 'local')?.name).toBe('Musée du Louvre');
    expect(museums.find(({ source }) => source === 'osm')?.address).toBe('Rue de Rivoli');
  });
});
