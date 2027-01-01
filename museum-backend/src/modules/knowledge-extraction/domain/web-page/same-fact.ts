const NOT_ONE_YEAR = [
  /\d{3,4}s\b/,
  /[-–—/]\s*\d/,
  /\b(?:ann[ée]es|si[èe]cle|century|jahrhundert|secolo|siglo)\b/i,
  /\b(?:avant|apr[èe]s|before|after|vor|nach)\b[^\d]{0,4}\d/i,
  /\b(?:et|ou|or|to|and|bis|until|jusqu)\b[^\d]{0,4}\d/i,
];
const BEFORE_CHRIST = [
  /\bav(?:ant|\.)?\s*(?:j\.?[\s-]*c|j[ée]sus|notre|n\.)/i,
  /\bbce?\b|\bbefore\s+(?:christ|the\s+common)/i,
  /\bv(?:or|\.)\s*(?:chr|unser|u\.)/i,
  /\ba\.\s?c\.|\b(?:avanti|antes\s+de)\s+cristo/i,
];
const NUMBERS_AND_WORDS = /\d+[.,]?\d*|[a-z]+/gi;
const CENTIMETRES: Record<string, number | undefined> = { mm: 0.1, cm: 1, m: 100 };
const SIZE_TOLERANCE_CM = 0.5 + 1e-9;

const yearOf = (text: string): number | null => {
  if (NOT_ONE_YEAR.some((several) => several.test(text))) return null;
  const years = text.match(/\d+/g)?.filter((digits) => digits.length >= 3) ?? [];
  if (years.length !== 1 || years[0].length > 4) return null;
  const isBeforeChrist = BEFORE_CHRIST.some((era) => era.test(text));
  return isBeforeChrist ? -Number(years[0]) : Number(years[0]);
};

const sizesOf = (text: string): number[] => {
  const sizes: number[] = [];
  let scale: number | undefined;
  for (const token of (text.match(NUMBERS_AND_WORDS) ?? []).reverse()) {
    if (/\d/.test(token)) {
      if (scale) sizes.unshift(Number(token.replace(',', '.')) * scale);
    } else if (token.length > 1 || token === 'm') {
      scale = CENTIMETRES[token.toLowerCase()];
    }
  }
  return sizes;
};

const wordsOf = (name: string): string[] =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort((one, other) => one.localeCompare(other));

const sameYear = (one: string, other: string): boolean => {
  const year = yearOf(one);
  return year !== null && year === yearOf(other);
};

const sameSize = (one: string, other: string): boolean => {
  const sizes = sizesOf(one);
  const others = sizesOf(other);
  return (
    sizes.length > 0 &&
    sizes.length === others.length &&
    sizes.every((size, index) => Math.abs(size - others[index]) <= SIZE_TOLERANCE_CM)
  );
};

const sameName = (one: string, other: string): boolean =>
  wordsOf(one).length > 0 && wordsOf(one).join(' ') === wordsOf(other).join(' ');

export const isSameArtist = (one: string, other: string): boolean => {
  const [fewer, more] = [wordsOf(one), wordsOf(other)].sort((a, b) => a.length - b.length);
  return fewer.length > 0 && fewer.every((word) => more.includes(word));
};

const AGREEMENTS: Record<string, ((one: string, other: string) => boolean) | undefined> = {
  date: sameYear,
  artist: sameName,
  dimensions: sameSize,
};

export const agree = (field: string, one: string, other: string): boolean =>
  AGREEMENTS[field]?.(one, other) ?? false;
