import { createHash } from 'node:crypto';
import { isIPv6 } from 'node:net';

import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { getRedisRateLimitStore } from '@shared/middleware/rate-limit.middleware';
import { msUntilMidnightUtc, utcDayKey } from '@shared/utils/utc-day';

import type { CountedUnit } from '@shared/middleware/redis-rate-limit-store';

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

export const hashIp = (ip: string): string => createHash('sha256').update(ip).digest('hex');

export const takeToday = async (counter: string): Promise<CountedUnit | null> => {
  const store = getRedisRateLimitStore();
  if (!store) return null;
  try {
    return await store.countInRedis(`${counter}:${utcDayKey()}`, msUntilMidnightUtc());
  } catch (error) {
    logger.warn('daily_counter_unavailable', { counter, error: errorMessage(error) });
    return null;
  }
};

export const countToday = async (counter: string): Promise<number | null> =>
  (await takeToday(counter))?.count ?? null;

export const countNetworkToday = async (counter: string, ip: string): Promise<number | null> =>
  await countToday(`${counter}:${hashIp(networkOf(ip))}`);
