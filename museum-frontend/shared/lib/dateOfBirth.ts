const ISO_REGEX = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/;
const DMY_REGEX = /^(?<day>\d{1,2})[/.-](?<month>\d{1,2})[/.-](?<year>\d{4})$/;

const pad = (value: number): string => value.toString().padStart(2, '0');

const isRealCalendarDate = (year: number, month: number, day: number): boolean => {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
};

export function parseDateOfBirth(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const typed = raw.trim();
  const parts = (ISO_REGEX.exec(typed) ?? DMY_REGEX.exec(typed))?.groups;
  if (!parts) return null;

  const [year, month, day] = [Number(parts.year), Number(parts.month), Number(parts.day)];
  if (year < 1900 || year > new Date().getUTCFullYear()) return null;
  if (!isRealCalendarDate(year, month, day)) return null;

  return `${String(year)}-${pad(month)}-${pad(day)}`;
}
