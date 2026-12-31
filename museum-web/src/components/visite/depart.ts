import { MUSEUMS, type MuseumId } from '@/content/artworks';
import type { Locale } from '@/lib/i18n';

const LOOP = Object.keys(MUSEUMS) as MuseumId[];

const NEAREST: Record<MuseumId, string> = {
  louvre: 'Europe/Paris Europe/Luxembourg',
  'national-gallery':
    'Europe/London Europe/Dublin Europe/Guernsey Europe/Isle_of_Man Europe/Jersey Atlantic/Faroe Atlantic/Faeroe Atlantic/Reykjavik',
  rijksmuseum: 'Europe/Amsterdam Europe/Brussels',
  'hamburger-kunsthalle':
    'Europe/Berlin Europe/Busingen Europe/Copenhagen Europe/Oslo Europe/Stockholm Europe/Helsinki Europe/Mariehamn Europe/Tallinn Europe/Riga Europe/Vilnius Europe/Warsaw Europe/Prague Europe/Minsk Europe/Kyiv Europe/Kiev Europe/Kaliningrad Europe/Moscow Europe/Kirov Europe/Astrakhan Europe/Samara Europe/Saratov Europe/Ulyanovsk Europe/Volgograd Arctic/Longyearbyen',
  uffizi:
    'Europe/Rome Europe/San_Marino Europe/Vatican Europe/Monaco Europe/Malta Europe/Zurich Europe/Vaduz Europe/Vienna Europe/Ljubljana Europe/Zagreb Europe/Bratislava Europe/Budapest Europe/Belgrade Europe/Sarajevo Europe/Podgorica Europe/Skopje Europe/Tirane Europe/Athens Europe/Sofia Europe/Bucharest Europe/Chisinau Europe/Istanbul Europe/Simferopol Asia/Nicosia Asia/Famagusta',
  prado:
    'Europe/Madrid Africa/Ceuta Atlantic/Canary Europe/Andorra Europe/Gibraltar Europe/Lisbon Atlantic/Madeira Atlantic/Azores',
};

export const visitOrder = (timeZone: string | undefined, locale: Locale): MuseumId[] => {
  const nearest = LOOP.find((id) => NEAREST[id].split(' ').includes(timeZone ?? ''));
  const start = LOOP.indexOf(nearest ?? (locale === 'fr' ? 'louvre' : 'national-gallery'));
  return [...LOOP.slice(start), ...LOOP.slice(0, start)];
};
