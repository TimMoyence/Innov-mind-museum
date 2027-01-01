import {
  closed,
  dayOf,
  hoursAt,
  notCovered,
  open,
  ORSAY,
} from '../../helpers/museum/opening-hours';

const SPRING_AND_WINTER = 'Apr 15-Sep 30: Tu-Su 10:00-18:00; Oct 01-Apr 14: Tu-Su 10:00-17:00';
const HOLIDAYS_NAMED_IN_SUMMER = 'Apr-Oct: Mo-Su,PH 10:00-18:00; Nov-Mar: Mo-Su 10:00-17:00';

describe('HOR-8 · closed on 1 January, 1 May and 25 December unless the museum says otherwise', () => {
  it.each([
    [ORSAY, '2027-05-01 12:00', closed],
    [ORSAY, '2027-04-30 12:00', open('09:30', '18:00')],
    [ORSAY, '2027-01-01 13:00', closed],
    ['09:30-19:00', '2026-12-25 12:00', closed],
    ['09:30-19:00', '2026-12-26 12:00', open('09:30', '19:00')],
    ['Mo-Su 10:00-18:00; May 01 10:00-14:00', '2027-05-01 12:00', open('10:00', '14:00')],
    ['Mo-Su,PH 10:00-18:00', '2027-05-01 12:00', open('10:00', '18:00')],
    [ORSAY, '2027-07-14 12:00', open('09:30', '18:00')],
    ['24/7', '2027-01-01 12:00', open('00:00', '23:59')],
    [SPRING_AND_WINTER, '2027-05-01 12:00', closed],
    ['Mo-Su 10:00-18:00; Dec 20-31 10:00-17:00', '2026-12-25 12:00', closed],
    ['May 01 10:00-14:00; Mo-Su 10:00-18:00', '2027-05-01 16:00', open('10:00', '18:00')],
    ['PH off; May 01 10:00-14:00', '2027-05-01 12:00', closed],
    ['Apr-Oct: Tu-Su 10:00-18:00', '2027-01-01 12:00', notCovered],
    ['Jan-Apr: Mo-Su 10:00-18:00', '2027-04-28 12:00', open('10:00', '18:00')],
    [HOLIDAYS_NAMED_IN_SUMMER, '2026-12-25 12:00', closed],
    [HOLIDAYS_NAMED_IN_SUMMER, '2027-05-01 12:00', open('10:00', '18:00')],
    [HOLIDAYS_NAMED_IN_SUMMER, '2026-12-26 12:00', open('10:00', '17:00')],
  ])('reads %s at %s', (raw, local, expected) => {
    expect(hoursAt(raw, local)).toMatchObject(expected);
  });

  it.each([
    ['2027-05-01 12:00', { sat: 'closed', sun: '09:30-18:00', thu: '09:30-21:45' }],
    ['2027-04-30 12:00', { sat: 'closed', sun: '09:30-18:00' }],
    ['2027-01-01 13:00', { fri: 'closed', sat: '09:30-18:00' }],
  ])('closes that day only in the week shown from %s', (local, expected) => {
    const hours = hoursAt(ORSAY, local);
    expect(hours.weekly).toHaveLength(7);
    for (const [day, text] of Object.entries(expected)) {
      expect(`${day} ${dayOf(hours, day as 'mon')}`).toBe(`${day} ${text}`);
    }
  });

  it('hides the week when the holiday falls outside the described period', () => {
    expect(hoursAt('Jan-Apr: Mo-Su 10:00-18:00', '2027-04-28 12:00').weekly).toEqual([]);
  });
});
