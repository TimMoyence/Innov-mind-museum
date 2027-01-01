import { useAdminLocale } from './admin-dictionary';

export type DateLocaleTag = 'fr-FR' | 'en-US';

export function useDateLocale(): DateLocaleTag {
  return useAdminLocale() === 'fr' ? 'fr-FR' : 'en-US';
}

export function formatDate(
  d: Date | string,
  locale: DateLocaleTag,
  opts?: Intl.DateTimeFormatOptions,
): string {
  return new Date(d).toLocaleDateString(locale, opts);
}

export const formatShortDate = (d: Date | string, locale: DateLocaleTag): string =>
  formatDate(d, locale, { day: 'numeric', month: 'short', year: 'numeric' });

export const formatUnbrokenDate = (d: Date | string, locale: DateLocaleTag): string =>
  formatShortDate(d, locale).replaceAll(' ', '\u00a0');

export function formatTime(d: Date | string, locale: DateLocaleTag): string {
  return new Date(d).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(d: Date | string, locale: DateLocaleTag): string {
  return new Date(d).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
}
