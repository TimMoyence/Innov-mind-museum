import { METERS_PER_DEGREE, osmMuseum, searchWith } from 'tests/helpers/museum/osm-search';
import { haversineDistanceMeters } from '@shared/utils/haversine';
import { museumNamesAreSimilar } from '@shared/utils/string-similarity';

import type { BoundingBox } from '@modules/museum/domain/museum/museum.repository.interface';

jest.mock('@shared/utils/haversine', () => {
  const actual = jest.requireActual('@shared/utils/haversine');
  return { ...actual, haversineDistanceMeters: jest.fn(actual.haversineDistanceMeters) };
});

jest.mock('@shared/utils/string-similarity', () => {
  const actual = jest.requireActual('@shared/utils/string-similarity');
  return { ...actual, museumNamesAreSimilar: jest.fn(actual.museumNamesAreSimilar) };
});

const STEP = 4_000 / METERS_PER_DEGREE;
const REGION: BoundingBox = [8.9, 46.9, 11.6, 49];

const grid = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    osmMuseum(
      'Heimatmuseum',
      47 + Math.floor(index / 50) * STEP,
      9 + ((index % 50) * STEP) / Math.cos((48 * Math.PI) / 180),
    ),
  );

const directory = Array.from({ length: 20 }, (_, index) => ({
  name: `Musaium ${String(index)}`,
  slug: `musaium-${String(index)}`,
  latitude: 47 + STEP / 2,
  longitude: 9 + ((index + 0.5) * STEP) / Math.cos((48 * Math.PI) / 180),
}));

const comparisons = () => ({
  distances: jest.mocked(haversineDistanceMeters).mock.calls.length,
  names: jest.mocked(museumNamesAreSimilar).mock.calls.length,
});

const costOf = async (count: number) => {
  jest.clearAllMocks();
  const { useCase } = await searchWith({ osm: grid(count) });
  const { count: shown } = await useCase.execute({ bbox: REGION });
  expect(shown).toBe(count);
  return comparisons();
};

describe('CAR-3 · the cost of a search grows with the museums, not with their square', () => {
  beforeEach(() => jest.clearAllMocks());

  it('CAR-3 · 2,000 museums of the same name are all shown, each compared with its neighbours', async () => {
    const { useCase } = await searchWith({ locals: directory, osm: grid(2_000) });

    const { museums } = await useCase.execute({ bbox: REGION });

    expect(museums.filter(({ source }) => source === 'osm')).toHaveLength(2_000);
    expect(museums.filter(({ source }) => source === 'local')).toHaveLength(20);
    expect(comparisons().distances).toBeLessThan(100_000);
    expect(comparisons().names).toBeLessThan(100_000);
  });

  it('CAR-3 · twice the museums cost at most three times more', async () => {
    const half = await costOf(1_000);
    const full = await costOf(2_000);

    expect(full.distances).toBeLessThanOrEqual(3 * half.distances);
  });
});
