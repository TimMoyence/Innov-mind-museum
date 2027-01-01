import type { SupportedLocale } from '@shared/i18n/locale';

export type LocalizedText = Record<SupportedLocale, string>;

export interface Artwork {
  title: LocalizedText;
  artist: LocalizedText;
  year: LocalizedText;
  imageUrl: string;
  description: string;
  funFact: LocalizedText;
  museum: LocalizedText;
}

export type DailyArtworkDTO = Record<keyof Artwork, string>;
