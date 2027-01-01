import { SearchMuseumsUseCase } from '@modules/museum/useCase/search/searchMuseums.useCase';
import { InMemoryMuseumRepository } from 'tests/helpers/museum/inMemoryMuseumRepository';

import type { BoundingBox } from '@modules/museum/domain/museum/museum.repository.interface';
import type { CachedOverpassSearchFn, OverpassMuseumResult } from '@shared/http/overpass.client';

export const METERS_PER_DEGREE = (6_371_000 * Math.PI) / 180;

export const LOUVRE = { name: 'Louvre', slug: 'louvre', latitude: 48.8606, longitude: 2.3376 };
export const ORSAY = { name: 'Orsay', slug: 'orsay', latitude: 48.86, longitude: 2.3266 };
export const TOKYO = { name: 'Tokyo', slug: 'tokyo', latitude: 35.7188, longitude: 139.7765 };
export const SAN_FRANCISCO = {
  name: 'San Francisco',
  slug: 'san-francisco',
  latitude: 37.7857,
  longitude: -122.4011,
};

export const osmMuseum = (
  name: string,
  latitude: number,
  longitude: number,
  address: string | null = null,
): OverpassMuseumResult => ({
  name,
  address,
  latitude,
  longitude,
  osmId: 1,
  museumType: 'general',
});

interface LocalMuseum {
  name: string;
  slug: string;
  latitude: number;
  longitude: number;
}

export async function searchWith({
  locals = [],
  osm = [],
}: {
  locals?: LocalMuseum[];
  osm?: OverpassMuseumResult[] | ((area: BoundingBox) => OverpassMuseumResult[]);
}) {
  const repository = new InMemoryMuseumRepository();
  for (const local of locals) await repository.create(local);
  const overpassSearch = jest.fn<
    ReturnType<CachedOverpassSearchFn>,
    Parameters<CachedOverpassSearchFn>
  >(async ({ bbox }) => (typeof osm === 'function' ? osm(bbox as BoundingBox) : osm));
  return { useCase: new SearchMuseumsUseCase(repository, { overpassSearch }), overpassSearch };
}
