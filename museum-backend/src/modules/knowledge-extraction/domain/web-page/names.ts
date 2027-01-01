const BETWEEN_WORDS = /[^\p{L}\p{N}-]+/u;
const IDEOGRAPH = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const LIGATURES: readonly [RegExp, string][] = [
  [/œ/g, 'oe'],
  [/æ/g, 'ae'],
  [/ß/g, 'ss'],
  [/[‐‑]/g, '-'],
  [
    /(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])・(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu,
    '',
  ],
];
const ARTICLES = new Set(
  'a an the le la les l un une des du de d el los las lo un una unos unas il i gli uno der die das den dem ein eine al'.split(
    ' ',
  ),
);

const MAX_WORDS_READ = 60;
const MAX_NAME_WORDS = 20;
const MAX_NAME_IDEOGRAPHS = 24;

export const withoutAccents = (text: string): string =>
  text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

const wordsOf = (text: string): string[] => {
  return LIGATURES.reduce(
    (kept, [sign, letters]) => kept.replace(sign, letters),
    withoutAccents(text),
  )
    .split(BETWEEN_WORDS)
    .map((word) => word.split('-').filter(Boolean).join('-'))
    .filter(Boolean);
};

const isName = (words: readonly string[]): boolean =>
  words.some((word) => !ARTICLES.has(word)) &&
  !(words.length === 1 && words[0].length === 1 && IDEOGRAPH.test(words[0]));

const slicesOf = <T>(items: readonly T[], maxLength: number): T[][] =>
  items.flatMap((_item, start) =>
    Array.from({ length: Math.min(maxLength, items.length - start) }, (_slot, more) =>
      items.slice(start, start + more + 1),
    ),
  );

export const nameOf = (text: string): string | null => {
  const words = wordsOf(text);
  return isName(words) ? words.join(' ') : null;
};

export const namesIn = (question: string): string[] => {
  const words = wordsOf(question).slice(0, MAX_WORDS_READ);
  const inWords = slicesOf(words, MAX_NAME_WORDS).filter(isName);
  const inIdeographs = words
    .filter((word) => IDEOGRAPH.test(word))
    .flatMap((word) => slicesOf(Array.from(word).slice(0, MAX_WORDS_READ), MAX_NAME_IDEOGRAPHS))
    .filter((signs) => signs.length > 1);
  return [
    ...new Set([
      ...inWords.map((name) => name.join(' ')),
      ...inIdeographs.map((name) => name.join('')),
    ]),
  ];
};
