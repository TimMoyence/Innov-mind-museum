import { serviceUnavailable, tooManyRequests } from '@shared/errors/app.error';
import { countNetworkToday, countToday } from '@shared/rate-limit/daily-count';
import { msUntilMidnightUtc } from '@shared/utils/utc-day';
import { env } from '@src/config/env';

const COUNTER = 'site-question';
const QUESTIONS_PER_ADDRESS = 3;
const QUESTIONS_PER_DAY = 1_000;

const closed = () =>
  serviceUnavailable('Live questions are closed for now', { code: 'SITE_QUESTIONS_CLOSED' });

export const reserveSiteQuestion = async (ip: string): Promise<number> => {
  const asked = await countNetworkToday(COUNTER, ip);
  if (asked === null) throw closed();
  if (asked > QUESTIONS_PER_ADDRESS) {
    throw tooManyRequests('Daily question limit reached', {
      code: 'DAILY_LIMIT_REACHED',
      retryAfterSec: msUntilMidnightUtc() / 1_000,
    });
  }
  if (env.llm.costGuard.killSwitch) throw closed();
  const total = await countToday(`${COUNTER}:all`);
  if (total === null || total > QUESTIONS_PER_DAY) throw closed();
  return QUESTIONS_PER_ADDRESS - asked;
};
