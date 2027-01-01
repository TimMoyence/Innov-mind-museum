import {
  closed,
  dayOf,
  hoursAt,
  MUCEM,
  notCovered,
  open,
} from '../../helpers/museum/opening-hours';

const SUMMER_ONLY = 'Apr-Oct: Tu-Su 10:00-18:00';

describe('HOR-6 · nothing is claimed for a period the museum does not describe', () => {
  it.each([
    [MUCEM, '2026-09-15 12:00'],
    [SUMMER_ONLY, '2027-01-06 12:00'],
    ['Tu off', '2027-01-06 12:00'],
    ['Jan 01 off', '2027-01-04 12:00'],
    ['PH 10:00-18:00', '2027-01-06 12:00'],
  ])('shows no hours for %s at %s', (raw, local) => {
    const hours = hoursAt(raw, local);
    expect(hours).toMatchObject(notCovered);
    expect(hours.weekly).toEqual([]);
  });

  it('keeps the status of the day but hides a week that is not fully described', () => {
    const hours = hoursAt(MUCEM, '2027-08-28 12:00');
    expect(hours).toMatchObject(open('10:00', '20:00'));
    expect(hours.weekly).toEqual([]);
  });

  it('closes the whole week when the museum says so', () => {
    const hours = hoursAt(`${SUMMER_ONLY}; Nov-Mar off`, '2027-01-06 12:00');
    expect(hours).toMatchObject(closed);
    expect(hours.weekly.map((row) => row.opens)).toEqual(Array.from({ length: 7 }, () => null));
  });

  it('reads a day left out of a described week as closed', () => {
    const hours = hoursAt('Tu-Su 10:00-18:00', '2027-01-04 12:00');
    expect(hours).toMatchObject(closed);
    expect(dayOf(hours, 'mon')).toBe('closed');
  });
});
