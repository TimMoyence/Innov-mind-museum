import {
  closed,
  closedUntil,
  hoursAt,
  open,
  ORSAY,
  unreadable,
} from '../../helpers/museum/opening-hours';

describe('HOR-7 · the last rule wins, and a dated closure always does', () => {
  it.each([
    [ORSAY, '2027-01-07 20:00', open('09:30', '21:45')],
    [ORSAY, '2027-01-08 20:00', closed],
    ['PH off; Mo-Su 10:00-18:00', '2027-05-06 12:00', closed],
    ['Mo,PH off; Mo-Su 10:00-18:00', '2027-05-06 12:00', closed],
    ['Mo,PH off; Mo-Su 10:00-18:00', '2027-01-04 12:00', open('10:00', '18:00')],
    ['Mo-Su 10:00-18:00; Dec 24-26 off', '2026-12-26 12:00', closed],
    ['Mo-Su 10:00-18:00; Dec 24-26 off', '2026-12-27 12:00', open('10:00', '18:00')],
    ['Mo-Su 10:00-18:00, Th 10:00-21:00', '2027-01-07 20:00', open('10:00', '21:00')],
    ['Mo-Su 10:00-18:00, Th off', '2027-01-07 12:00', closed],
    ['Mo-Fr 10:00-12:00, We 14:00-18:00', '2027-01-06 11:00', open('10:00', '12:00')],
    ['Mo-Fr 10:00-12:00; We 14:00-18:00', '2027-01-06 11:00', closedUntil('14:00', '18:00')],
    ['Dec 15-Jan 05 off; Mo-Su 10:00-18:00', '2027-01-04 11:00', closed],
    ['Dec 15-Jan 05 off; Mo-Su 10:00-18:00', '2027-01-06 11:00', open('10:00', '18:00')],
    ['Mo off; Jul-Aug: Mo-Su 10:00-20:00', '2027-07-05 12:00', open('10:00', '20:00')],
    ['Apr-Sep: Mo-Fr 10:00-18:00, Sa-Su 10:00-19:00', '2027-07-05 12:00', unreadable],
  ])('reads %s at %s', (raw, local, expected) => {
    expect(hoursAt(raw, local)).toMatchObject(expected);
  });
});
