import { createRateLimitMiddleware } from '@shared/middleware/rate-limit.middleware';
import { msUntilMidnightUtc, utcDayKey } from '@shared/utils/utc-day';
import { env } from '@src/config/env';

import type { Request, RequestHandler } from 'express';

const DAILY_CHAT_LIMIT = Math.max(1, env.freeTierDailyChatLimit);

export const dailyChatLimit: RequestHandler = createRateLimitMiddleware({
  bucketName: '',
  limit: DAILY_CHAT_LIMIT,
  windowMs: () => msUntilMidnightUtc(),
  errorCode: 'DAILY_LIMIT_REACHED',
  errorMessage: 'Daily chat limit reached',
  statusCode: 429,
  keyGenerator: (req: Request) => {
    const userId = (req.user as { id?: unknown } | undefined)?.id;
    if (typeof userId !== 'number' && typeof userId !== 'string') return null;
    if (userId === '') return null;
    return `daily-chat:${String(userId)}:${utcDayKey()}`;
  },
});
