import type { ChatUiEnrichedImage } from './chatSessionLogic.pure';

const SOURCE_CREDITS: Partial<Record<ChatUiEnrichedImage['source'], string>> = {
  wikidata: 'Wikimedia Commons',
  commons: 'Wikimedia Commons',
  musaium: 'Musaium',
};

export const photoCredit = ({
  attribution,
  license,
  source,
}: Partial<ChatUiEnrichedImage>): string | null =>
  [attribution, license].filter(Boolean).join(' · ') ||
  (source ? (SOURCE_CREDITS[source] ?? null) : null);
