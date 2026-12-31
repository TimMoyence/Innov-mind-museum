import { haversineDistanceMeters } from '@/features/museum/application/haversine';

describe('haversineDistanceMeters', () => {
  it('returns ~340 km (340 000 m) for Paris to London', () => {
    const distance = haversineDistanceMeters(48.8566, 2.3522, 51.5074, -0.1278);
    expect(distance).toBeGreaterThan(330_000);
    expect(distance).toBeLessThan(350_000);
  });

  it('returns 0 for the same point', () => {
    const distance = haversineDistanceMeters(48.8566, 2.3522, 48.8566, 2.3522);
    expect(distance).toBe(0);
  });

  it('handles negative coordinates (Buenos Aires to Cape Town)', () => {
    const distance = haversineDistanceMeters(-34.6037, -58.3816, -33.9249, 18.4241);
    expect(distance).toBeGreaterThan(6_800_000);
    expect(distance).toBeLessThan(7_100_000);
  });

  it('handles large distances — near-antipodal points', () => {
    const distance = haversineDistanceMeters(90, 0, -90, 0);
    expect(distance).toBeGreaterThan(20_000_000);
    expect(distance).toBeLessThan(20_100_000);
  });

  it('returns same distance regardless of argument order', () => {
    const d1 = haversineDistanceMeters(48.8566, 2.3522, 51.5074, -0.1278);
    const d2 = haversineDistanceMeters(51.5074, -0.1278, 48.8566, 2.3522);
    expect(Math.abs(d1 - d2)).toBeLessThan(1);
  });

  it('handles equator-to-equator at different longitudes', () => {
    const distance = haversineDistanceMeters(0, 0, 0, 90);
    expect(distance).toBeGreaterThan(9_900_000);
    expect(distance).toBeLessThan(10_100_000);
  });
});
