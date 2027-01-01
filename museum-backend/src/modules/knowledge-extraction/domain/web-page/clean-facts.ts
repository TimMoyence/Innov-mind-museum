import { parse } from 'tldts';

import { maskPersonalData } from '@shared/pii/mask-personal-data';

import type { PageFacts } from './web-page.types';

const LINK_START = /https?:\/\/|www\./i;
const HOST_CHARACTERS = /^[A-Za-z0-9.-]+$/;
const UNREADABLE = /(?!\s)[\p{Cc}\p{Cs}]/gu;
const MASKS = /\[(?:EMAIL|PHONE|IBAN|CARD)\]/g;

const isSentenceBreak = (text: string): boolean =>
  text !== text.toUpperCase() && /\.[A-Z][^.]*$/.test(text);

const isHost = (text: string): boolean => {
  if (!text.includes('.') || !HOST_CHARACTERS.test(text) || isSentenceBreak(text)) return false;
  const { domain, isIcann } = parse(text);
  return domain !== null && isIcann === true;
};

const isWebAddress = (word: string): boolean =>
  LINK_START.test(word) || word.split(/[^A-Za-z0-9.-]/).some(isHost);

const wordsOf = (text: string): string[] => text.split(/\s+/).filter(Boolean);

const withoutContacts = (value: string): string | null => {
  const withoutLinks = wordsOf(value.replace(UNREADABLE, ''))
    .filter((word) => !isWebAddress(word))
    .join(' ');
  const masked = maskPersonalData(withoutLinks).text.replace(MASKS, '');
  return wordsOf(masked).join(' ') || null;
};

const cleanValues = <T extends object>(facts: T): T =>
  Object.fromEntries(
    Object.entries(facts).map(([field, value]) => [
      field,
      typeof value === 'string' ? withoutContacts(value) : null,
    ]),
  ) as T;

export const cleanFacts = ({ artwork, museum }: PageFacts): PageFacts => {
  const cleanArtwork = artwork && cleanValues(artwork);
  const cleanMuseum = museum && cleanValues(museum);
  return {
    artwork: cleanArtwork?.title ? cleanArtwork : null,
    museum: cleanMuseum?.name ? cleanMuseum : null,
  };
};
