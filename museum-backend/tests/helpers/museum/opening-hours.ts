import { parseOpeningHours } from '@modules/museum/adapters/secondary/parsers/opening-hours-parser';

import type {
  OpeningDay,
  ParsedOpeningHours,
} from '@modules/museum/domain/enrichment/enrichment.types';

const PARIS_OFFSET = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Paris',
  timeZoneName: 'longOffset',
});

export const LOUVRE =
  'Mo,Th,Sa-Su 09:00-18:00; Tu off; We,Fr 09:00-21:00; Jan 01,May 01,Dec 25 off';
export const LILLE =
  'Mo 14:00-18:00; We-Su 10:00-18:00; Tu off; Jan 01,May 01,Jul 14,Nov 01,Dec 25 off';
export const MUCEM =
  'May-Jun: Mo-Su 10:00-19:00; Nov-Apr: Mo-Su 10:00-18:00; Jul-Aug: We-Mo 10:00-20:00';
export const LYON = 'We,Th,Sa-Mo 10:00-18:00, Fr 10:30-18:00';
export const ORSAY = 'Tu-Su 09:30-18:00; Th 09:30-21:45';

export const paris = (local: string): Date => {
  const [day, time] = local.split(' ');
  const offset = PARIS_OFFSET.formatToParts(new Date(`${day}T12:00:00Z`)).find(
    (part) => part.type === 'timeZoneName',
  );
  return new Date(`${day}T${time}:00${(offset?.value ?? '').replace('GMT', '')}`);
};

export const hoursAt = (raw: string, local: string): ParsedOpeningHours =>
  parseOpeningHours(raw, paris(local));

export const dayOf = (hours: ParsedOpeningHours, day: OpeningDay): string => {
  const row = hours.weekly.find((candidate) => candidate.day === day);
  if (!row) return 'absent';
  return row.opens === null ? 'closed' : `${row.opens}-${String(row.closes)}`;
};

export const open = (opensAtLocal: string, closesAtLocal: string) => ({
  status: 'open',
  statusReason: 'currently_open',
  opensAtLocal,
  closesAtLocal,
});

export const closedUntil = (opensAtLocal: string, closesAtLocal: string) => ({
  status: 'closed',
  statusReason: 'currently_closed',
  opensAtLocal,
  closesAtLocal,
});

export const closed = {
  status: 'closed',
  statusReason: 'currently_closed',
  opensAtLocal: null,
  closesAtLocal: null,
};

export const unreadable = {
  status: 'unknown',
  statusReason: 'unparseable',
  opensAtLocal: null,
  closesAtLocal: null,
};

export const notCovered = {
  status: 'unknown',
  statusReason: 'no_data',
  opensAtLocal: null,
  closesAtLocal: null,
};
