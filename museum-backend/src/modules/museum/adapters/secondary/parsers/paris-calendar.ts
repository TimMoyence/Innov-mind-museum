const DAY_MS = 86_400_000;
const FIXED_HOLIDAYS = [101, 501, 508, 714, 815, 1101, 1111, 1225];
const HOLIDAYS_AFTER_EASTER = [1, 39, 50];

const PARIS_CLOCK = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Paris',
  dateStyle: 'short',
  timeStyle: 'short',
});

export interface CalendarDay {
  weekday: number;
  yearDay: number;
  isPublicHoliday: boolean;
}

function easterSunday(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d =
    (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const shift = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  return Date.UTC(year, Math.floor(shift / 31) - 1, (shift % 31) + 1);
}

function toCalendarDay(time: number): CalendarDay {
  const date = new Date(time);
  const yearDay = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  const daysAfterEaster = (time - easterSunday(date.getUTCFullYear())) / DAY_MS;
  return {
    weekday: (date.getUTCDay() + 6) % 7,
    yearDay,
    isPublicHoliday:
      FIXED_HOLIDAYS.includes(yearDay) || HOLIDAYS_AFTER_EASTER.includes(daysAfterEaster),
  };
}

export function parisWeekFrom(now: Date): { time: string; days: CalendarDay[] } {
  const [date, time] = PARIS_CLOCK.format(now).split(' ');
  const today = Date.parse(`${date}T00:00:00Z`);
  return {
    time,
    days: Array.from({ length: 7 }, (_, offset) => toCalendarDay(today + offset * DAY_MS)),
  };
}
