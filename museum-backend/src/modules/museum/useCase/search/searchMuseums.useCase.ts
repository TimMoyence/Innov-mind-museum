import { errorMessage } from '@shared/errors/error-message';
import { geocodeWithNominatim } from '@shared/http/nominatim.client';
import {
  createCachedOverpassClient,
  queryOverpassMuseums,
  type CachedOverpassSearchFn,
  type MuseumCategory,
  type OverpassMuseumResult,
} from '@shared/http/overpass.client';
import { logger } from '@shared/logger/logger';
import { EARTH_RADIUS_M, haversineDistanceMeters, toRad } from '@shared/utils/haversine';
import { museumNamesAreSimilar } from '@shared/utils/string-similarity';

import type { Museum } from '@modules/museum/domain/museum/museum.entity';
import type {
  BoundingBox,
  IMuseumRepository,
} from '@modules/museum/domain/museum/museum.repository.interface';
import type { CacheService } from '@shared/cache/cache.port';

export type { MuseumCategory } from '@shared/http/overpass.client';

export interface SearchMuseumsInput {
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  q?: string;
  bbox?: BoundingBox;
}

export interface SearchMuseumEntry {
  id?: number;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  distance: number;
  source: 'local' | 'osm';
  museumType: MuseumCategory;
  openingHours?: string;
  website?: string;
  phone?: string;
  imageUrl?: string;
  description?: string;
  wheelchair?: string;
}

export interface SearchMuseumsResult {
  museums: SearchMuseumEntry[];
  count: number;
}

const DEFAULT_RADIUS = 30_000;
const MAX_RADIUS = 50_000;
const SAME_PLACE_METERS = 100;
const SAME_NAME_METERS = 500;
const MAX_OSM_AREA_METERS = 300_000;

type LocalMuseumWithCoords = Pick<
  SearchMuseumEntry,
  'name' | 'address' | 'latitude' | 'longitude' | 'museumType' | 'description'
> & { id: number };

const withCoords = (museums: Museum[]): LocalMuseumWithCoords[] =>
  museums.flatMap(({ id, name, address, latitude, longitude, museumType, description }) =>
    latitude == null || longitude == null
      ? []
      : [
          {
            id,
            name,
            address: address ?? null,
            latitude,
            longitude,
            museumType,
            description: description ?? undefined,
          },
        ],
  );

async function fetchLocalMuseumsWithCoords(
  repository: IMuseumRepository,
): Promise<LocalMuseumWithCoords[]> {
  try {
    return withCoords(await repository.findAll({ activeOnly: true }));
  } catch (error) {
    logger.warn('Failed to fetch local museums for search merge', {
      error: errorMessage(error),
    });
    return [];
  }
}

type Place = Pick<SearchMuseumEntry, 'name' | 'latitude' | 'longitude'>;

const isSameMuseum = (a: Place, b: Place): boolean => {
  const distance = haversineDistanceMeters(a.latitude, a.longitude, b.latitude, b.longitude);
  return (
    distance <= SAME_PLACE_METERS ||
    (distance <= SAME_NAME_METERS && museumNamesAreSimilar(a.name, b.name))
  );
};

const addressLength = (museum: OverpassMuseumResult): number => museum.address?.length ?? 0;

const moreComplete = (
  best: OverpassMuseumResult,
  other: OverpassMuseumResult,
): OverpassMuseumResult => {
  const gain = addressLength(other) - addressLength(best) || other.name.length - best.name.length;
  return gain > 0 ? other : best;
};

const cellOf = ({ latitude, longitude }: Place): [number, number, number] => {
  const [lat, lng] = [toRad(latitude), toRad(longitude)];
  const cell = (ratio: number): number => Math.floor((ratio * EARTH_RADIUS_M) / SAME_NAME_METERS);
  return [
    cell(Math.cos(lat) * Math.cos(lng)),
    cell(Math.cos(lat) * Math.sin(lng)),
    cell(Math.sin(lat)),
  ];
};

const cellsAround = ([x, y, z]: [number, number, number]): string[] =>
  [x - 1, x, x + 1].flatMap((i) =>
    [y - 1, y, y + 1].flatMap((j) => [z - 1, z, z + 1].map((k) => [i, j, k].join())),
  );

function groupNeighbours(museums: readonly OverpassMuseumResult[]): number[] {
  const groups = museums.map((_, index) => index);
  const groupOf = (index: number): number => {
    let group = index;
    while (groups[group] !== group) {
      groups[group] = groups[groups[group]];
      group = groups[group];
    }
    return group;
  };
  const byCell = new Map<string, number[]>();
  for (const [index, museum] of museums.entries()) {
    const cell = cellOf(museum);
    for (const other of cellsAround(cell).flatMap((key) => byCell.get(key) ?? [])) {
      if (!isSameMuseum(museums[other], museum)) continue;
      const [first, last] = [groupOf(other), groupOf(index)].sort((a, b) => a - b);
      groups[last] = first;
    }
    const sameCell = byCell.get(cell.join());
    if (sameCell) sameCell.push(index);
    else byCell.set(cell.join(), [index]);
  }
  return museums.map((_, index) => groupOf(index));
}

function dedupeOsmResults(osmResults: readonly OverpassMuseumResult[]): OverpassMuseumResult[] {
  const kept = new Map<number, OverpassMuseumResult>();
  for (const [index, group] of groupNeighbours(osmResults).entries()) {
    const best = kept.get(group);
    kept.set(group, best ? moreComplete(best, osmResults[index]) : osmResults[index]);
  }
  return [...kept.values()];
}

function mergeAndDedupe(
  centerLat: number,
  centerLng: number,
  radius: number | null,
  locals: readonly LocalMuseumWithCoords[],
  osmResults: readonly OverpassMuseumResult[],
): SearchMuseumEntry[] {
  const entries: SearchMuseumEntry[] = [];

  for (const m of locals) {
    const distance = haversineDistanceMeters(centerLat, centerLng, m.latitude, m.longitude);
    if (radius == null || distance <= radius) {
      entries.push({ ...m, distance: Math.round(distance), source: 'local' });
    }
  }

  const dedupedOsm = dedupeOsmResults(osmResults);
  for (const osm of dedupedOsm) {
    if (locals.some((local) => isSameMuseum(local, osm))) continue;
    const distance = haversineDistanceMeters(centerLat, centerLng, osm.latitude, osm.longitude);
    entries.push({
      name: osm.name,
      address: osm.address,
      latitude: osm.latitude,
      longitude: osm.longitude,
      distance: Math.round(distance),
      source: 'osm',
      museumType: osm.museumType,
      openingHours: osm.openingHours,
      website: osm.website,
      phone: osm.phone,
      imageUrl: osm.imageUrl,
      description: osm.description,
      wheelchair: osm.wheelchair,
    });
  }

  return entries;
}

const isTooWideForOsm = ([minLng, minLat, maxLng, maxLat]: BoundingBox): boolean => {
  const nearestToEquator = Math.max(minLat, -maxLat, 0);
  const height = EARTH_RADIUS_M * toRad(maxLat - minLat);
  const width = EARTH_RADIUS_M * toRad(maxLng - minLng) * Math.cos(toRad(nearestToEquator));
  return Math.max(height, width) > MAX_OSM_AREA_METERS;
};

function splitAtAntimeridian([minLng, minLat, maxLng, maxLat]: BoundingBox): BoundingBox[] {
  if (maxLng - minLng >= 360) return [[-180, minLat, 180, maxLat]];
  const turn = minLng < -180 ? 360 : 0;
  const [west, east] = [minLng + turn, maxLng + turn];
  if (east <= 180) return [[west, minLat, east, maxLat]];
  if (west >= 180) return [[west - 360, minLat, east - 360, maxLat]];
  return [
    [west, minLat, 180, maxLat],
    [-180, minLat, east - 360, maxLat],
  ];
}

function named(entries: SearchMuseumEntry[], q: string | undefined): SearchMuseumsResult {
  const wanted = q?.toLowerCase();
  const museums = wanted
    ? entries.filter(({ name }) => name.toLowerCase().includes(wanted))
    : entries;
  return { museums, count: museums.length };
}

const nearestFirst = (entries: SearchMuseumEntry[], q: string | undefined): SearchMuseumsResult =>
  named(
    [...entries].sort((a, b) => a.distance - b.distance),
    q,
  );

export interface SearchMuseumsDeps {
  cache?: CacheService;
  overpassSearch?: CachedOverpassSearchFn;
}

export class SearchMuseumsUseCase {
  private readonly overpassSearch: CachedOverpassSearchFn;

  constructor(
    private readonly repository: IMuseumRepository,
    cacheOrDeps?: CacheService | SearchMuseumsDeps,
  ) {
    const deps: SearchMuseumsDeps = isSearchDeps(cacheOrDeps)
      ? cacheOrDeps
      : { cache: cacheOrDeps };

    if (deps.overpassSearch) {
      this.overpassSearch = deps.overpassSearch;
    } else if (deps.cache) {
      this.overpassSearch = createCachedOverpassClient(deps.cache);
    } else {
      this.overpassSearch = (params) => queryOverpassMuseums(params);
    }
  }

  async execute(input: SearchMuseumsInput): Promise<SearchMuseumsResult> {
    if (input.bbox) {
      return await this.executeBboxSearch(input.bbox, input.q);
    }
    return await this.executeRadiusSearch(input);
  }

  private async executeBboxSearch(
    bbox: BoundingBox,
    q: string | undefined,
  ): Promise<SearchMuseumsResult> {
    const [minLng, minLat, maxLng, maxLat] = bbox;
    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;

    const areas = splitAtAntimeridian(bbox);

    const locals = await Promise.all(areas.map((area) => this.fetchLocalInBbox(area)));
    const osmResults = isTooWideForOsm(bbox)
      ? []
      : await Promise.all(areas.map((area) => this.overpassSearch({ bbox: area })));

    const entries = mergeAndDedupe(centerLat, centerLng, null, locals.flat(), osmResults.flat());

    return nearestFirst(entries, q);
  }

  private async executeRadiusSearch(input: SearchMuseumsInput): Promise<SearchMuseumsResult> {
    const { q } = input;
    let { lat, lng } = input;

    if ((lat == null || lng == null) && q) {
      const geocoded = await geocodeWithNominatim(q);
      if (geocoded) {
        lat = geocoded.lat;
        lng = geocoded.lng;
        logger.info('Geocoded text query to coordinates', { q, lat, lng });
      }
    }

    const localMuseums = await fetchLocalMuseumsWithCoords(this.repository);

    if (lat == null || lng == null) {
      return named(
        localMuseums.map((m) => ({ ...m, distance: 0, source: 'local' as const })),
        q,
      );
    }

    const radius = Math.min(input.radiusMeters ?? DEFAULT_RADIUS, MAX_RADIUS);

    const osmResults = await this.overpassSearch({ lat, lng, radiusMeters: radius });
    const entries = mergeAndDedupe(lat, lng, radius, localMuseums, osmResults);

    return nearestFirst(entries, q);
  }

  private async fetchLocalInBbox(bbox: BoundingBox): Promise<LocalMuseumWithCoords[]> {
    try {
      return withCoords(await this.repository.findInBoundingBox(bbox));
    } catch (error) {
      logger.warn('Failed to fetch local museums in bbox', {
        error: errorMessage(error),
        bbox,
      });
      return [];
    }
  }
}

function isSearchDeps(arg: CacheService | SearchMuseumsDeps | undefined): arg is SearchMuseumsDeps {
  if (!arg) return false;
  return 'cache' in arg || 'overpassSearch' in arg;
}
