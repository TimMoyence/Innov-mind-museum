import type { WebPage } from './web-page.entity';
import type { MuseumFacts } from './web-page.types';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const PAGE_LIFE_MS = 90 * DAY_MS;
const VISIT_INFO_LIFE_MS = 7 * DAY_MS;
const PAUSE_BETWEEN_ATTEMPTS_MS = DAY_MS;

const VISIT_INFO: readonly string[] = [
  'openingHours',
  'admissionFees',
  'currentExhibitions',
] satisfies (keyof MuseumFacts)[];

export const oldestFreshReading = (now: Date): Date => new Date(now.getTime() - PAGE_LIFE_MS);

export const lastRetryableAttempt = (now: Date): Date =>
  new Date(now.getTime() - PAUSE_BETWEEN_ATTEMPTS_MS);

export const freshUntil = (field: string, readAt: Date): Date =>
  new Date(readAt.getTime() + (VISIT_INFO.includes(field) ? VISIT_INFO_LIFE_MS : PAGE_LIFE_MS));

export const isFresh = (field: string, readAt: Date, now: Date): boolean =>
  now < freshUntil(field, readAt);

export const isToRead = ({ readAt, attemptedAt, museum }: WebPage, now: Date): boolean => {
  if (attemptedAt > lastRetryableAttempt(now)) return false;
  if (!readAt) return true;
  const carried = Object.entries(museum ?? {}).flatMap(([field, value]) => (value ? [field] : []));
  return ['page', ...carried].some((field) => !isFresh(field, readAt, now));
};
