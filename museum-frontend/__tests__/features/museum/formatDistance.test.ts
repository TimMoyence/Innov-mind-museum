import {
  formatDistance,
  type DistanceTFunction,
} from '@/features/museum/application/formatDistance';

const t: DistanceTFunction = (key, opts) => `${key}:${String(opts.distance)}`;

describe('formatDistance', () => {
  it('formats values < 1000 m with the distance_m key and meter rounding', () => {
    expect(formatDistance(0, t)).toBe('museumDirectory.distance_m:0');
    expect(formatDistance(1, t)).toBe('museumDirectory.distance_m:1');
    expect(formatDistance(450, t)).toBe('museumDirectory.distance_m:450');
    expect(formatDistance(999, t)).toBe('museumDirectory.distance_m:999');
  });

  it('rounds fractional meters to the nearest integer', () => {
    expect(formatDistance(123.4, t)).toBe('museumDirectory.distance_m:123');
    expect(formatDistance(123.5, t)).toBe('museumDirectory.distance_m:124');
  });

  it('formats values ≥ 1000 m with the distance_km key and 1 decimal', () => {
    expect(formatDistance(1_000, t)).toBe('museumDirectory.distance_km:1');
    expect(formatDistance(1_234, t)).toBe('museumDirectory.distance_km:1.2');
    expect(formatDistance(2_500, t)).toBe('museumDirectory.distance_km:2.5');
    expect(formatDistance(15_678, t)).toBe('museumDirectory.distance_km:15.7');
  });

  it('switches unit exactly at the 1000 m boundary', () => {
    expect(formatDistance(999, t)).toBe('museumDirectory.distance_m:999');
    expect(formatDistance(1_000, t)).toBe('museumDirectory.distance_km:1');
  });
});
