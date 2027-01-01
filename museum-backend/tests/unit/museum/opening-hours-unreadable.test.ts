import { closed, hoursAt, notCovered, open, unreadable } from '../../helpers/museum/opening-hours';

describe('HOR-3 · one unreadable rule makes the whole schedule unknown', () => {
  it.each([
    'Mo-Fr 10-18',
    'Xx-Yy 10:00-18:00',
    'Mo-Su 10:00-18:00; sur rendez-vous',
    'Mo-Fr 10:00-25:00',
    'Mo-Su 22:00-02:00',
    'Mo-Su 10:00-10:00',
    'Mo-Su 10:00-18:60',
    'Mo-Su 24:00-24:00',
    'Mo-Su 10:00-18:00; Feb 30 off',
    'Mo-Su 10:00-18:00; SH off',
    'Mo-Su 10:00-18:00; 2027 Jan 01 off',
    'Mo-Su 10:00-18:00; week 01-10 off',
    'Mo-Su sunrise-sunset',
    'Mo-Su 10:00+',
    'Mo-Su 10:00-18:00 "sur rendez-vous"',
    '24/7; Mo off',
    'Mo-Fr',
    'Mo-Su 10:00-18:00,',
  ])('does not guess %s', (raw) => {
    const hours = hoursAt(raw, '2027-01-06 23:00');
    expect(hours).toMatchObject({ raw, ...unreadable });
    expect(hours.weekly.map((row) => row.opens)).toEqual(Array.from({ length: 7 }, () => null));
  });

  it('accepts midnight as a closing time', () => {
    expect(hoursAt('Mo-Su 10:00-24:00', '2027-01-06 23:59')).toMatchObject(open('10:00', '24:00'));
  });

  it('keeps 24/7 open until the last minute', () => {
    expect(hoursAt('24/7', '2027-01-06 23:59')).toMatchObject(open('00:00', '23:59'));
  });

  it('ignores empty rules', () => {
    expect(hoursAt('Mo-Su 10:00-18:00;; Jan 06 off;', '2027-01-06 12:00')).toMatchObject(closed);
  });

  it('says there is no data when the text is empty', () => {
    expect(hoursAt(' ', '2027-01-06 12:00')).toMatchObject(notCovered);
  });
});
