import { msUntilMidnightUtc, utcDayKey } from '@shared/utils/utc-day';

describe('utc-day', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    [new Date('2026-12-31T23:59:59.999Z'), '2026-12-31'],
    [Date.UTC(2027, 0, 1), '2027-01-01'],
    [new Date('2027-01-01T00:30:00+02:00'), '2026-12-31'],
  ])('rend le jour UTC de %s', (at, day) => {
    expect(utcDayKey(at)).toBe(day);
  });

  it.each([
    ['2026-12-31T00:00:00.000Z', 86_400_000],
    ['2026-12-31T23:00:00.000Z', 3_600_000],
    ['2026-12-31T23:59:59.900Z', 1_000],
  ])('à %s, minuit UTC est dans %i ms, une seconde au moins', (now, expected) => {
    jest.useFakeTimers({ now: new Date(now) });

    expect(msUntilMidnightUtc()).toBe(expected);
    expect(utcDayKey()).toBe('2026-12-31');
  });
});
