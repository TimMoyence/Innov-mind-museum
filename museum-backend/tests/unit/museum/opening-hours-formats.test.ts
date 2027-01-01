import {
  closed,
  closedUntil,
  dayOf,
  hoursAt,
  LILLE,
  LOUVRE,
  LYON,
  MUCEM,
  open,
} from '../../helpers/museum/opening-hours';

const SPRING_AND_WINTER = 'Apr 15-Sep 30: Tu-Su 10:00-18:00; Oct 01-Apr 14: Tu-Su 10:00-17:00';
const ALL_CLOSED = Array.from({ length: 7 }, () => null);

describe('HOR-2 · the formats museums really use are understood', () => {
  it.each([
    [LOUVRE, '2027-01-01 13:00', closed],
    [LOUVRE, '2026-12-31 20:00', closed],
    [LOUVRE, '2027-01-08 20:00', open('09:00', '21:00')],
    [LILLE, '2027-01-04 11:00', closedUntil('14:00', '18:00')],
    [LILLE, '2027-07-14 12:00', closed],
    [MUCEM, '2026-07-21 12:00', closed],
    [MUCEM, '2026-07-22 19:30', open('10:00', '20:00')],
    [MUCEM, '2027-01-08 17:00', open('10:00', '18:00')],
    [MUCEM, '2027-04-30 21:00', closed],
    [LYON, '2027-01-08 10:15', closedUntil('10:30', '18:00')],
    [LYON, '2027-01-05 11:00', closed],
    [LYON, '2027-01-09 11:00', open('10:00', '18:00')],
    [SPRING_AND_WINTER, '2027-04-14 17:30', closed],
    [SPRING_AND_WINTER, '2027-04-15 17:30', open('10:00', '18:00')],
    ['09:30-19:00', '2027-01-04 12:00', open('09:30', '19:00')],
    ['Mo-Su 10:00-18:00; PH off', '2027-05-06 12:00', closed],
    ['Mo-Su 10:00-18:00; PH off', '2027-03-29 12:00', closed],
    ['Mo-Su 10:00-18:00; PH off', '2027-03-28 12:00', open('10:00', '18:00')],
    ['Mo-Su 10:00-18:00; Jan 01 off', '2027-01-04 12:00', open('10:00', '18:00')],
    ['Mo-Su 10:00-18:00; Jan 4 off', '2027-01-04 12:00', closed],
    ['Mo-Su 10:00-18:00; Jan 4 OFF', '2027-01-04 12:00', closed],
    ['Mo-Su 10:00-18:00; Feb 29 off', '2028-02-29 12:00', closed],
    ['Mo-Su 10:00-18:00; PH off', '2028-04-17 12:00', closed],
    ['Mo-Su 10:00-18:00; PH off', '2030-04-22 12:00', closed],
  ])('reads %s at %s', (raw, local, expected) => {
    expect(hoursAt(raw, local)).toMatchObject(expected);
  });

  it.each([
    [LOUVRE, '2027-01-01 13:00', { fri: 'closed', sat: '09:00-18:00' }],
    [LOUVRE, '2026-12-31 20:00', { fri: 'closed', sat: '09:00-18:00' }],
    [LILLE, '2027-07-14 12:00', { wed: 'closed', thu: '10:00-18:00' }],
    [MUCEM, '2027-04-30 21:00', { fri: '10:00-18:00', sat: 'closed', sun: '10:00-19:00' }],
  ] as const)('shows the seven coming days of %s from %s', (raw, local, expected) => {
    const hours = hoursAt(raw, local);
    expect(hours.weekly.map((row) => row.day)).toEqual([
      'mon',
      'tue',
      'wed',
      'thu',
      'fri',
      'sat',
      'sun',
    ]);
    for (const [day, text] of Object.entries(expected)) {
      expect(`${day} ${dayOf(hours, day as 'mon')}`).toBe(`${day} ${text}`);
    }
  });

  it('applies hours without a day to the whole week', () => {
    const { weekly } = hoursAt('09:30-19:00', '2027-01-04 12:00');
    expect(weekly.map((row) => `${String(row.opens)}-${String(row.closes)}`)).toEqual(
      Array.from({ length: 7 }, () => '09:30-19:00'),
    );
  });

  it.each(['closed', 'off', 'Closed', 'Mo-Su off'])('reads %s as closed all week', (raw) => {
    const hours = hoursAt(raw, '2027-01-04 12:00');
    expect(hours).toMatchObject(closed);
    expect(hours.weekly.map((row) => row.opens)).toEqual(ALL_CLOSED);
  });

  it.each([
    '2027-01-01',
    '2027-03-29',
    '2027-05-01',
    '2027-05-06',
    '2027-05-08',
    '2027-05-17',
    '2027-07-14',
    '2027-08-15',
    '2027-11-01',
    '2027-11-11',
    '2027-12-25',
  ])('knows that %s is a French public holiday', (day) => {
    expect(hoursAt('Mo-Su 10:00-18:00; PH off', `${day} 12:00`)).toMatchObject(closed);
  });
});
