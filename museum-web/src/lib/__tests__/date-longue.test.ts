import { describe, expect, it } from 'vitest';

import { formatLongDate } from '@/lib/i18n';

describe('SITE-SEO-3 · formatLongDate', () => {
  it.each([
    ['2026-12-30', 'fr', '30 décembre 2026'],
    ['2026-12-30', 'en', 'December 30, 2026'],
    ['2026-12-30T23:59:59.999Z', 'fr', '30 décembre 2026'],
    ['2027-01-01T00:00:00.000Z', 'en', 'January 1, 2027'],
  ] as const)('%s en %s : %s, sans glisser d’un jour', (date, locale, written) => {
    expect(formatLongDate(date, locale)).toBe(written);
  });

  it('une date illisible est refusée, jamais affichée', () => {
    expect(() => formatLongDate('30 décembre 2026', 'fr')).toThrow(RangeError);
  });
});
