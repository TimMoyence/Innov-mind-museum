import { assertMatchesOpenApiResponse } from 'tests/helpers/openapi/openapi-response-validator';

import { makeEnrichmentView } from '../../helpers/museum/in-memory-museum-enrichment-cache';
import { closed, closedUntil, dayOf, hoursAt, open } from '../../helpers/museum/opening-hours';

import type { ParsedOpeningHours } from '@modules/museum/domain/enrichment/enrichment.types';

const LUNCH_BREAK = 'Mo-Fr 10:00-12:00,14:00-18:00';
const MORNING = { opens: '10:00', closes: '12:00' };
const AFTERNOON = { opens: '14:00', closes: '18:00' };

const checkContract = (openingHours: unknown): void => {
  assertMatchesOpenApiResponse({
    path: '/api/museums/{id}/enrichment',
    method: 'get',
    statusCode: 200,
    payload: {
      status: 'ready',
      data: makeEnrichmentView({ openingHours: openingHours as ParsedOpeningHours }),
    },
  });
};

describe('HOR-5 · a lunch break is never shown as open', () => {
  it.each([
    [LUNCH_BREAK, '2027-01-06 11:00', open('10:00', '12:00')],
    [LUNCH_BREAK, '2027-01-06 12:00', closedUntil('14:00', '18:00')],
    [LUNCH_BREAK, '2027-01-06 13:00', closedUntil('14:00', '18:00')],
    [LUNCH_BREAK, '2027-01-06 15:00', open('14:00', '18:00')],
    [LUNCH_BREAK, '2027-01-06 19:00', closed],
    [LUNCH_BREAK, '2027-01-03 12:00', closed],
    ['Mo-Fr 14:00-18:00,10:00-12:00', '2027-01-06 11:00', open('10:00', '12:00')],
    ['Mo-Fr 10:00-12:00,12:00-18:00', '2027-01-06 11:00', open('10:00', '18:00')],
    ['Mo-Fr 10:00-14:00, 12:00-18:00', '2027-01-06 11:00', open('10:00', '18:00')],
    ['Mo-Fr 10:00-18:00,12:00-14:00', '2027-01-06 15:00', open('10:00', '18:00')],
  ])('reads %s at %s', (raw, local, expected) => {
    expect(hoursAt(raw, local)).toMatchObject(expected);
  });

  it('gives every range of each day, and the first opening for the published app', () => {
    const hours = hoursAt(LUNCH_BREAK, '2027-01-03 12:00');
    expect(dayOf(hours, 'mon')).toBe('10:00-18:00');
    expect(hours.weekly[2]).toEqual({
      day: 'wed',
      opens: '10:00',
      closes: '18:00',
      ranges: [MORNING, AFTERNOON],
    });
    expect(hours.weekly[6]).toEqual({ day: 'sun', opens: null, closes: null, ranges: [] });
  });

  it.each([
    ['Mo-Su 10:00-18:00', [{ opens: '10:00', closes: '18:00' }]],
    ['24/7', [{ opens: '00:00', closes: '23:59' }]],
    ['Mo-Fr 10-18', []],
  ])('fills the ranges of the seven days of %s', (raw, ranges) => {
    const { weekly } = hoursAt(raw, '2027-01-06 12:00');
    expect(weekly).toHaveLength(7);
    for (const row of weekly) expect(row).toMatchObject({ ranges });
  });

  it('declares the ranges in the API contract', () => {
    const hours = hoursAt(LUNCH_BREAK, '2027-01-06 11:00');
    checkContract(hours);
    const withoutRanges = hours.weekly.map(({ day, opens, closes }) => ({ day, opens, closes }));
    expect(() => {
      checkContract({ ...hours, weekly: withoutRanges });
    }).toThrow(/ranges/);
  });
});
