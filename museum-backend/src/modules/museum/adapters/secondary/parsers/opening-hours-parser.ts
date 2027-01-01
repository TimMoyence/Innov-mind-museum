import {
  readOpeningRules,
  UnreadableHours,
  type OpeningRule,
} from '@modules/museum/adapters/secondary/parsers/opening-rules';
import {
  parisWeekFrom,
  type CalendarDay,
} from '@modules/museum/adapters/secondary/parsers/paris-calendar';

import type {
  OpeningDay,
  OpeningRange,
  ParsedOpeningDay,
  ParsedOpeningHours,
} from '@modules/museum/domain/enrichment/enrichment.types';

const WEEK: OpeningDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const ALWAYS_OPEN = '24/7';
const CLOSED_UNLESS_NAMED = [101, 501, 1225];

const toRow = (day: OpeningDay, ranges: OpeningRange[]): ParsedOpeningDay => ({
  day,
  opens: ranges.at(0)?.opens ?? null,
  closes: ranges.at(-1)?.closes ?? null,
  ranges,
});

const unknown = (
  raw: string,
  statusReason: 'unparseable' | 'no_data',
  weekly: ParsedOpeningDay[],
): ParsedOpeningHours => ({
  raw,
  status: 'unknown',
  statusReason,
  closesAtLocal: null,
  opensAtLocal: null,
  weekly,
});

const allOpen = (raw: string): ParsedOpeningHours => ({
  raw,
  status: 'open',
  statusReason: 'currently_open',
  closesAtLocal: '23:59',
  opensAtLocal: '00:00',
  weekly: WEEK.map((day) => toRow(day, [{ opens: '00:00', closes: '23:59' }])),
});

const covers = ({ periods }: OpeningRule, { yearDay }: CalendarDay): boolean =>
  periods.length === 0 ||
  periods.some(({ from, to }) =>
    from <= to ? yearDay >= from && yearDay <= to : yearDay >= from || yearDay <= to,
  );

const isForHolidaysOnly = (rule: OpeningRule): boolean =>
  rule.publicHolidays && rule.weekdays.length === 0;

const appliesTo = (rule: OpeningRule, day: CalendarDay): boolean =>
  (rule.publicHolidays && day.isPublicHoliday) ||
  (!isForHolidaysOnly(rule) && (rule.weekdays.length === 0 || rule.weekdays.includes(day.weekday)));

const isDated = (rule: OpeningRule, day: CalendarDay): boolean =>
  rule.periods.length > 0 || (rule.publicHolidays && day.isPublicHoliday);

const names = (rule: OpeningRule, day: CalendarDay): boolean =>
  (rule.publicHolidays && covers(rule, day)) ||
  rule.periods.some(({ from, to }) => from === day.yearDay && to === day.yearDay);

const isClosure = (rule: OpeningRule): boolean => rule.ranges.length === 0;

function applyRule(
  ranges: OpeningRange[] | null,
  rule: OpeningRule,
  day: CalendarDay,
): OpeningRange[] | null {
  if (!appliesTo(rule, day)) {
    return isClosure(rule) || isForHolidaysOnly(rule) ? ranges : (ranges ?? []);
  }
  return rule.addsToPrevious && !isClosure(rule)
    ? [...(ranges ?? []), ...rule.ranges]
    : rule.ranges;
}

function declaredRanges(rules: OpeningRule[], day: CalendarDay): OpeningRange[] | null {
  const covering = rules.filter((rule) => covers(rule, day));
  const isClosedOnThatDate = covering.some(
    (rule) => isClosure(rule) && appliesTo(rule, day) && isDated(rule, day),
  );
  if (isClosedOnThatDate) return [];
  return covering.reduce<OpeningRange[] | null>(
    (ranges, rule) => applyRule(ranges, rule, day),
    null,
  );
}

function joinRanges(ranges: OpeningRange[]): OpeningRange[] {
  const joined: OpeningRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.opens.localeCompare(b.opens))) {
    const last = joined.at(-1);
    if (!last || range.opens > last.closes) joined.push({ ...range });
    else if (range.closes > last.closes) last.closes = range.closes;
  }
  return joined;
}

function rangesOn(rules: OpeningRule[], day: CalendarDay): OpeningRange[] | null {
  const ranges = declaredRanges(rules, day);
  if (!ranges) return null;
  const isClosedByDefault =
    CLOSED_UNLESS_NAMED.includes(day.yearDay) && !rules.some((rule) => names(rule, day));
  return isClosedByDefault ? [] : joinRanges(ranges);
}

function weekOf(rules: OpeningRule[], days: CalendarDay[]): ParsedOpeningDay[] {
  const rows: ParsedOpeningDay[] = [];
  for (const day of [...days].sort((a, b) => a.weekday - b.weekday)) {
    const ranges = rangesOn(rules, day);
    if (!ranges) return [];
    rows.push(toRow(WEEK[day.weekday], ranges));
  }
  return rows;
}

function readRulesOrNull(groups: string[]): OpeningRule[] | null {
  try {
    return readOpeningRules(groups);
  } catch (error) {
    if (error instanceof UnreadableHours) return null;
    throw error;
  }
}

function statusAt(
  time: string,
  ranges: OpeningRange[],
): Omit<ParsedOpeningHours, 'raw' | 'weekly'> {
  const range = ranges.find(({ closes }) => time < closes);
  if (!range) {
    return {
      status: 'closed',
      statusReason: 'currently_closed',
      closesAtLocal: null,
      opensAtLocal: null,
    };
  }
  const isOpen = time >= range.opens;
  return {
    status: isOpen ? 'open' : 'closed',
    statusReason: isOpen ? 'currently_open' : 'currently_closed',
    closesAtLocal: range.closes,
    opensAtLocal: range.opens,
  };
}

export function parseOpeningHours(raw: string, now: Date = new Date()): ParsedOpeningHours {
  const closedWeek = WEEK.map((day) => toRow(day, []));
  const groups = raw
    .split(';')
    .map((group) => group.trim())
    .filter(Boolean);
  if (groups.length === 0) return unknown(raw, 'no_data', closedWeek);
  if (groups.length === 1 && groups[0] === ALWAYS_OPEN) return allOpen(raw);

  const rules = readRulesOrNull(groups);
  if (!rules) return unknown(raw, 'unparseable', closedWeek);

  const { time, days } = parisWeekFrom(now);
  const today = rangesOn(rules, days[0]);
  if (!today) return unknown(raw, 'no_data', []);
  return { raw, ...statusAt(time, today), weekly: weekOf(rules, days) };
}
