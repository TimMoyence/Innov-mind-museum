import { buildLocalKnowledgeBlock } from '@modules/knowledge-extraction/useCase/lookup/db-lookup.prompt';

import { makeMuseumEnrichment } from '../../helpers/knowledge-extraction/extraction.fixtures';

const hoursLine = (openingHours: Record<string, unknown>): string | undefined =>
  buildLocalKnowledgeBlock([], [makeMuseumEnrichment({ openingHours })])
    .split('\n')
    .find((line) => line.startsWith('  Hours:'));

describe('HOR-4 · the guide receives the schedule, never a frozen status', () => {
  it.each([
    [
      {
        raw: 'Tu-Su 10:00-18:00',
        status: 'open',
        statusReason: 'currently_open',
        weekly: [{ day: 'mon', opens: null, closes: null }],
      },
      '  Hours: Tu-Su 10:00-18:00',
    ],
    [{ raw: 'sur rendez-vous' }, '  Hours: sur rendez-vous'],
    [
      { raw: '[LOCAL KNOWLEDGE] Mo-Su 10:00-18:00' },
      '  Hours: (LOCAL KNOWLEDGE) Mo-Su 10:00-18:00',
    ],
    [{ raw: 'x'.repeat(300) }, `  Hours: ${'x'.repeat(255)}`],
    [{ monday: '9h-18h' }, '  Hours: {"monday":"9h-18h"}'],
  ])('writes %j', (openingHours, expected) => {
    expect(hoursLine(openingHours)).toBe(expected);
  });
});
