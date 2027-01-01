import { SUPPORTED_LOCALES } from '@shared/i18n/locale';

import type {
  Artwork,
  DailyArtworkDTO,
  LocalizedText,
} from '@modules/daily-art/domain/artwork.types';

const everywhere = (text: string): LocalizedText =>
  Object.fromEntries(SUPPORTED_LOCALES.map((locale) => [locale, text])) as LocalizedText;

export const makeArtwork = (overrides?: Partial<DailyArtworkDTO>): Artwork => {
  const card: DailyArtworkDTO = {
    title: 'Mona Lisa',
    artist: 'Leonardo da Vinci',
    year: 'c. 1503-1519',
    imageUrl: 'https://example.com/mona-lisa.jpg',
    description: 'A famous portrait',
    funFact: 'Has her own mailbox at the Louvre.',
    museum: 'Louvre, Paris',
    ...overrides,
  };
  return {
    ...card,
    title: everywhere(card.title),
    artist: everywhere(card.artist),
    year: everywhere(card.year),
    funFact: everywhere(card.funFact),
    museum: everywhere(card.museum),
  };
};
