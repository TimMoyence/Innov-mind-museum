import { isIPv6 } from 'node:net';

import { hashIp } from '@modules/chat/useCase/guardrail/guardrail-friction.store';
import { serviceUnavailable, tooManyRequests } from '@shared/errors/app.error';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { getRedisRateLimitStore } from '@shared/middleware/rate-limit.middleware';
import { msUntilMidnightUtc, utcDayKey } from '@shared/utils/utc-day';
import { env } from '@src/config/env';

const QUESTIONS_PER_ADDRESS = 3;
const QUESTIONS_PER_DAY = 1_000;
const IPV4_MAPPED_PREFIX = '::ffff:';
const IPV6_GROUPS = 8;
const IPV6_NETWORK_GROUPS = 4;

const networkOf = (ip: string): string => {
  if (!isIPv6(ip)) return ip;
  if (ip.toLowerCase().startsWith(IPV4_MAPPED_PREFIX)) return ip.slice(IPV4_MAPPED_PREFIX.length);
  const [address] = ip.split('%');
  const [head, tail] = new URL(`http://[${address}]`).hostname.slice(1, -1).split('::');
  const left = head.split(':').filter(Boolean);
  const right = tail ? tail.split(':') : [];
  const zeros = Array<string>(IPV6_GROUPS - left.length - right.length).fill('0');
  return [...left, ...zeros, ...right].slice(0, IPV6_NETWORK_GROUPS).join(':');
};

const closed = () =>
  serviceUnavailable('Live questions are closed for now', { code: 'SITE_QUESTIONS_CLOSED' });

const countToday = async (scope: string): Promise<number> => {
  const store = getRedisRateLimitStore();
  if (!store) throw closed();
  try {
    const key = `site-question:${scope}:${utcDayKey()}`;
    return (await store.countInRedis(key, msUntilMidnightUtc())).count;
  } catch (error) {
    logger.warn('site_question_counter_unavailable', { error: errorMessage(error) });
    throw closed();
  }
};

export const reserveSiteQuestion = async (ip: string): Promise<number> => {
  const asked = await countToday(hashIp(networkOf(ip)));
  if (asked > QUESTIONS_PER_ADDRESS) {
    throw tooManyRequests('Daily question limit reached', {
      code: 'DAILY_LIMIT_REACHED',
      retryAfterSec: msUntilMidnightUtc() / 1_000,
    });
  }
  if (env.llm.costGuard.killSwitch) throw closed();
  if ((await countToday('all')) > QUESTIONS_PER_DAY) throw closed();
  return QUESTIONS_PER_ADDRESS - asked;
};
