import type { OpeningRange } from '@modules/museum/domain/enrichment/enrichment.types';

interface Period {
  from: number;
  to: number;
}

export interface OpeningRule {
  periods: Period[];
  weekdays: number[];
  publicHolidays: boolean;
  ranges: OpeningRange[];
  addsToPrevious: boolean;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTH_LENGTHS: Partial<Record<string, number>> = {
  Jan: 31,
  Feb: 29,
  Mar: 31,
  Apr: 30,
  May: 31,
  Jun: 30,
  Jul: 31,
  Aug: 31,
  Sep: 30,
  Oct: 31,
  Nov: 30,
  Dec: 31,
};
const MONTHS = Object.keys(MONTH_LENGTHS);
const PUBLIC_HOLIDAY = 'PH';
const TOKEN = /\s*(\d{2}:\d{2}(?!\d)|\d{1,2}(?!\d)|[A-Za-z]+|[-,:])/y;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const DAY_OF_MONTH = /^\d{1,2}$/;
const CLOSED = /^(?:off|closed)$/i;

export class UnreadableHours extends Error {}

class Tokens {
  private readonly texts: string[] = [];
  private position = 0;

  constructor(text: string) {
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < text.length) {
      const match = TOKEN.exec(text);
      if (!match) throw new UnreadableHours(text);
      this.texts.push(match[1]);
    }
  }

  peek(ahead = 0): string {
    return this.texts[this.position + ahead] ?? '';
  }

  isOver(): boolean {
    return this.position >= this.texts.length;
  }

  take(sign: string): boolean {
    if (this.peek() !== sign) return false;
    this.position += 1;
    return true;
  }

  read(accepts: (text: string) => boolean): string {
    const text = this.peek();
    if (!accepts(text)) throw new UnreadableHours(text);
    this.position += 1;
    return text;
  }
}

const isMonth = (text: string): boolean => MONTHS.includes(text);
const isWeekday = (text: string): boolean => WEEKDAYS.includes(text);
const isDayItem = (text: string): boolean => isWeekday(text) || text === PUBLIC_HOLIDAY;
const isTime = (text: string): boolean => TIME.test(text);

const yearDay = (month: string, day: number): number => (MONTHS.indexOf(month) + 1) * 100 + day;

function readDate(tokens: Tokens, month: string): number {
  const day = Number(tokens.read((text) => DAY_OF_MONTH.test(text)));
  if (day < 1 || day > (MONTH_LENGTHS[month] ?? 0)) throw new UnreadableHours(month);
  return yearDay(month, day);
}

function readPeriod(tokens: Tokens): Period {
  const month = tokens.read(isMonth);
  if (!DAY_OF_MONTH.test(tokens.peek())) {
    const lastMonth = tokens.take('-') ? tokens.read(isMonth) : month;
    return { from: yearDay(month, 1), to: yearDay(lastMonth, 31) };
  }
  const from = readDate(tokens, month);
  if (!tokens.take('-')) return { from, to: from };
  if (isMonth(tokens.peek())) return { from, to: readDate(tokens, tokens.read(isMonth)) };
  const to = readDate(tokens, month);
  if (to < from) throw new UnreadableHours(month);
  return { from, to };
}

function readPeriods(tokens: Tokens): Period[] {
  if (!isMonth(tokens.peek())) return [];
  const periods = [readPeriod(tokens)];
  while (tokens.take(',')) periods.push(readPeriod(tokens));
  tokens.take(':');
  return periods;
}

function readDayItem(tokens: Tokens): number[] {
  const first = tokens.read(isDayItem);
  if (first === PUBLIC_HOLIDAY) return [];
  const from = WEEKDAYS.indexOf(first);
  const to = tokens.take('-') ? WEEKDAYS.indexOf(tokens.read(isWeekday)) : from;
  const length = ((to - from + 7) % 7) + 1;
  return Array.from({ length }, (_, offset) => (from + offset) % 7);
}

function readDays(tokens: Tokens): Pick<OpeningRule, 'weekdays' | 'publicHolidays'> {
  const weekdays: number[] = [];
  let publicHolidays = false;
  if (!isDayItem(tokens.peek())) return { weekdays, publicHolidays };
  do {
    publicHolidays ||= tokens.peek() === PUBLIC_HOLIDAY;
    weekdays.push(...readDayItem(tokens));
  } while (tokens.take(','));
  return { weekdays, publicHolidays };
}

function readRange(tokens: Tokens): OpeningRange {
  const opens = tokens.read(isTime);
  tokens.read((text) => text === '-');
  const closes = tokens.read(isTime);
  if (closes <= opens) throw new UnreadableHours(closes);
  return { opens, closes };
}

function readRanges(tokens: Tokens): OpeningRange[] {
  if (CLOSED.test(tokens.peek())) {
    tokens.read(() => true);
    return [];
  }
  const ranges = [readRange(tokens)];
  while (tokens.peek() === ',' && isTime(tokens.peek(1))) {
    tokens.take(',');
    ranges.push(readRange(tokens));
  }
  return ranges;
}

function readRuleGroup(text: string): OpeningRule[] {
  const tokens = new Tokens(text);
  const rules: OpeningRule[] = [];
  do {
    const periods = readPeriods(tokens);
    const previous = rules.at(-1);
    if (previous && previous.periods.length > 0 && periods.length === 0) {
      throw new UnreadableHours(text);
    }
    rules.push({
      periods,
      ...readDays(tokens),
      ranges: readRanges(tokens),
      addsToPrevious: previous !== undefined,
    });
  } while (tokens.take(','));
  if (!tokens.isOver()) throw new UnreadableHours(text);
  return rules;
}

export const readOpeningRules = (groups: string[]): OpeningRule[] => groups.flatMap(readRuleGroup);
