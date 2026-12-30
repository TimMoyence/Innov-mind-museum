import fc from 'fast-check';

import { reserveSiteQuestion } from '@modules/chat/useCase/site/site-question.quota';

import { installSiteCounter } from '../../helpers/chat/site-question.fixtures';

const CAP_MILLIDOLLARS = 2_000;
const QUESTION_MILLIDOLLARS = 2;
const PER_ADDRESS = 3;

describe('SITE-DIRECT-3 · propriété du plafond', () => {
  it('SITE-DIRECT-3 · quel que soit le trafic, le site ne dépasse ni 2 $ ni trois questions par adresse', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: 0, max: 6 }), { maxLength: 700 }),
        async (questionsByAddress) => {
          installSiteCounter();
          const arrivals = questionsByAddress.flatMap((count, index) =>
            Array.from(
              { length: count },
              () => `10.0.${String(index >> 8)}.${String(index & 255)}`,
            ),
          );
          const outcomes = await Promise.allSettled(
            arrivals.map(async (ip) => await reserveSiteQuestion(ip)),
          );
          const admitted = outcomes.filter(({ status }) => status === 'fulfilled').length;
          const wanted = questionsByAddress.reduce(
            (sum, count) => sum + Math.min(count, PER_ADDRESS),
            0,
          );

          expect(admitted * QUESTION_MILLIDOLLARS).toBe(
            Math.min(wanted * QUESTION_MILLIDOLLARS, CAP_MILLIDOLLARS),
          );
        },
      ),
      { numRuns: 40, examples: [[Array.from({ length: 700 }, () => 6)], [[]]] },
    );
  });
});
