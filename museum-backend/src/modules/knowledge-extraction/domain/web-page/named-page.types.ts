import type { PageFacts } from './web-page.types';

export interface PageNames {
  artworkNames: string[];
  artistNames: string[];
  museumNames: string[];
}

export interface NamedPage extends PageFacts, PageNames {
  url: string;
  aliases: string[];
  readAt: Date | null;
}
