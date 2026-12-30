import { type Answer, answersFor } from '@/content/answers';
import { type Artwork, ARTWORKS, MUSEUMS, type MuseumId } from '@/content/artworks';
import { comparisonFor } from '@/content/comparison';
import type { Locale } from '@/lib/i18n';

export type Feature = 'photo' | 'level' | 'compare' | 'free' | 'listen' | 'detail';

interface Card {
  id: string;
  title: string;
  artist: string;
  date: string;
  size: Artwork['size'];
}

export interface Stop extends Card {
  museum: { id: MuseumId; name: string; city: string };
  feature: Feature;
  answers: Answer[];
  matches: Card[];
}

const STOPS: Record<MuseumId, [artworkId: string, feature: Feature]> = {
  louvre: ['liberty-leading-the-people', 'photo'],
  'national-gallery': ['arnolfini-portrait', 'level'],
  rijksmuseum: ['night-watch', 'compare'],
  'hamburger-kunsthalle': ['wanderer-above-the-sea-of-fog', 'free'],
  uffizi: ['birth-of-venus', 'listen'],
  prado: ['garden-of-earthly-delights', 'detail'],
};

const cardFor = (artworkId: string, locale: Locale): Card[] =>
  ARTWORKS.filter(({ id }) => id === artworkId).map(({ id, title, artist, date, size }) => ({
    id,
    title: title[locale],
    artist: artist[locale],
    date: date[locale],
    size,
  }));

export const stopsFor = (locale: Locale): Stop[] =>
  (Object.keys(MUSEUMS) as MuseumId[]).flatMap((id) => {
    const [artworkId, feature] = STOPS[id];
    return cardFor(artworkId, locale).map((card) => ({
      ...card,
      museum: { id, name: MUSEUMS[id].name[locale], city: MUSEUMS[id].city[locale] },
      feature,
      answers: answersFor(artworkId, locale),
      matches:
        feature === 'compare'
          ? comparisonFor(locale).flatMap((match) => cardFor(match.artworkId, locale))
          : [],
    }));
  });
