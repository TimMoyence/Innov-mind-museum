import type { FeatureCollection, Point } from 'geojson';

import type { MuseumFeatureProperties } from './buildMuseumFeatureCollection';
import { haversineDistanceMeters } from './haversine';

export const FIT_PADDING = 72;
const FIT_MIN_SPAN_DEG = 0.01;
export const SINGLE_POINT_ZOOM = 14;
const MAX_FIT_SPAN_METERS = 50_000;

export interface FitFlyTo {
  kind: 'flyTo';
  center: [number, number];
  zoom: number;
}

export interface FitBounds {
  kind: 'fitBounds';
  bounds: [number, number, number, number];
}

export type FitTarget = FitFlyTo | FitBounds | { kind: 'skip-empty' } | { kind: 'skip-too-wide' };

const paddedRange = (values: number[]): [number, number] => {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const margin = max - min < FIT_MIN_SPAN_DEG ? FIT_MIN_SPAN_DEG / 2 : 0;
  return [min - margin, max + margin];
};

export const computeMuseumMapFitTarget = (
  museumCollection: FeatureCollection<Point, MuseumFeatureProperties>,
  userLatitude: number | null,
  userLongitude: number | null,
): FitTarget => {
  const points: [number, number][] = museumCollection.features.map(
    (f) => f.geometry.coordinates as [number, number],
  );
  if (userLatitude !== null && userLongitude !== null) {
    points.push([userLongitude, userLatitude]);
  }
  const first = points[0];
  if (!first) return { kind: 'skip-empty' };
  if (points.length === 1) {
    return { kind: 'flyTo', center: first, zoom: SINGLE_POINT_ZOOM };
  }

  const [minLng, maxLng] = paddedRange(points.map(([lng]) => lng));
  const [minLat, maxLat] = paddedRange(points.map(([, lat]) => lat));

  const diagonalMeters = haversineDistanceMeters(minLat, minLng, maxLat, maxLng);
  if (diagonalMeters > MAX_FIT_SPAN_METERS) {
    return { kind: 'skip-too-wide' };
  }
  return { kind: 'fitBounds', bounds: [minLng, minLat, maxLng, maxLat] };
};
