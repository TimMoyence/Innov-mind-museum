import { notFound } from 'next/navigation';

import type en from '@/dictionaries/en.json';

export const locales = ['fr', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'fr';

export const resolveLocale = (input: string): Locale =>
  locales.find((locale) => locale === input) ?? defaultLocale;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  fr: () => import('@/dictionaries/fr.json').then((m) => m.default),
  en: () => import('@/dictionaries/en.json').then((m) => m.default),
};

export async function getDictionary(locale: Locale): Promise<Dictionary> {
  if (!locales.includes(locale)) notFound();
  return dictionaries[locale]();
}

export type Dictionary = typeof en;

export const formatLongDate = (date: string, locale: Locale): string =>
  new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-US', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(date));
