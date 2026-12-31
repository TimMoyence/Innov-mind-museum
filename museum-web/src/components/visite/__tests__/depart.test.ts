import { describe, expect, it } from 'vitest';

import { visitOrder } from '@/components/visite/depart';

const LOOP = [
  'louvre',
  'national-gallery',
  'rijksmuseum',
  'hamburger-kunsthalle',
  'uffizi',
  'prado',
] as const;

describe('SITE-VISITE-1 · musée de départ', () => {
  it('SITE-VISITE-1 · Madrid commence au Prado et suit la boucle', () => {
    expect(visitOrder('Europe/Madrid', 'fr')).toEqual([
      'prado',
      'louvre',
      'national-gallery',
      'rijksmuseum',
      'hamburger-kunsthalle',
      'uffizi',
    ]);
  });

  it.each([
    ['Europe/Paris', 'en', 'louvre'],
    ['Europe/London', 'fr', 'national-gallery'],
    ['Europe/Amsterdam', 'fr', 'rijksmuseum'],
    ['Europe/Berlin', 'fr', 'hamburger-kunsthalle'],
    ['Europe/Rome', 'fr', 'uffizi'],
    ['Atlantic/Canary', 'fr', 'prado'],
    ['Africa/Ceuta', 'en', 'prado'],
    ['Europe/Busingen', 'fr', 'hamburger-kunsthalle'],
    ['Europe/Brussels', 'fr', 'rijksmuseum'],
    ['Europe/Brussels', 'en', 'rijksmuseum'],
    ['Europe/Lisbon', 'fr', 'prado'],
    ['Europe/Vienna', 'fr', 'uffizi'],
    ['Europe/Copenhagen', 'en', 'hamburger-kunsthalle'],
    ['Europe/Dublin', 'fr', 'national-gallery'],
    ['America/New_York', 'fr', 'louvre'],
    ['Asia/Tokyo', 'en', 'national-gallery'],
    [undefined, 'en', 'national-gallery'],
    ['', 'fr', 'louvre'],
    ['Europe/Inconnue', 'fr', 'louvre'],
  ] as const)('SITE-VISITE-1 · %s en %s arrive : %s', (timeZone, locale, first) => {
    expect(visitOrder(timeZone, locale)[0]).toBe(first);
  });

  it('SITE-VISITE-1 · aucun musée vu deux fois ni oublié, quel que soit le départ', () => {
    for (const zone of Intl.supportedValuesOf('timeZone')) {
      expect(new Set(visitOrder(zone, 'fr'))).toEqual(new Set(LOOP));
    }
  });

  it('SITE-VISITE-1 · chaque fuseau d’Europe connu du navigateur a son musée le plus proche', () => {
    const european = Intl.supportedValuesOf('timeZone').filter((zone) =>
      zone.startsWith('Europe/'),
    );
    const unplaced = european.filter(
      (zone) => visitOrder(zone, 'fr')[0] === 'louvre' && visitOrder(zone, 'en')[0] !== 'louvre',
    );
    expect(unplaced).toEqual([]);
  });
});
