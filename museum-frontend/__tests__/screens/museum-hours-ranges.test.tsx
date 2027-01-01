import '../helpers/test-utils';

import type { OpeningDay, ParsedOpeningDay } from '@/features/museum/infrastructure/museumApi';

import { makeMuseumEnrichmentView } from '../helpers/factories/museum.factories';
import { inPage, mockMuseums, openMuseums } from '../helpers/museums-screen.setup';

const MORNING = { opens: '10:00', closes: '12:00' };
const AFTERNOON = { opens: '14:00', closes: '18:00' };
const ALL_DAY = { opens: '10:00', closes: '18:00' };

const row = (day: OpeningDay, ...ranges: ParsedOpeningDay['ranges']): ParsedOpeningDay => ({
  day,
  opens: ranges.at(0)?.opens ?? null,
  closes: ranges.at(-1)?.closes ?? null,
  ranges,
});

const hoursShown = async (...weekly: ParsedOpeningDay[]): Promise<string[]> => {
  mockMuseums.getEnrichment.mockResolvedValue({
    status: 'ready',
    data: makeMuseumEnrichmentView({
      openingHours: {
        raw: 'We 10:00-12:00,14:00-18:00',
        status: 'closed',
        statusReason: 'currently_closed',
        opensAtLocal: '14:00',
        closesAtLocal: '18:00',
        weekly,
      },
    }),
  });
  await openMuseums({ page: { id: '12', name: 'Louvre' } });
  return inPage()
    .getAllByText(/^(Lun|Mar|Mer|Jeu|Ven|Sam|Dim)/)
    .map(({ props }) => [props.children].flat().filter(Boolean).join(''));
};

describe('APP-2 · the week shows every opening range of the day', () => {
  it('writes the lunch break', async () => {
    expect(await hoursShown(row('wed', MORNING, AFTERNOON))).toEqual([
      'Mer 10:00–12:00, 14:00–18:00',
    ]);
  });

  it('groups only the days whose ranges are all the same', async () => {
    expect(
      await hoursShown(
        row('mon', MORNING, AFTERNOON),
        row('tue', MORNING, AFTERNOON),
        row('wed', ALL_DAY),
        row('thu', ALL_DAY),
        row('fri'),
        row('sat'),
        row('sun', ALL_DAY),
      ),
    ).toEqual([
      'Lun–Mar 10:00–12:00, 14:00–18:00',
      'Mer–Jeu 10:00–18:00',
      'Ven–Sam Fermé',
      'Dim 10:00–18:00',
    ]);
  });
});
