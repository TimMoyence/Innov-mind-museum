import { makePartialRequest, makePartialResponse } from 'tests/helpers/http/express-mock.helpers';

import {
  createSessionLimiter,
  createUserLimiter,
} from '@modules/chat/adapters/primary/http/helpers/chat-route.helpers';
import { clearRateLimitBuckets } from '@shared/middleware/rate-limit.middleware';
import { env } from '@src/config/env';

import type { RequestHandler } from 'express';

const refusals = async (
  limiter: RequestHandler,
  count: number,
  request: Parameters<typeof makePartialRequest>[0],
): Promise<number> => {
  const next = jest.fn();
  for (let i = 0; i < count; i += 1) {
    await limiter(makePartialRequest(request), makePartialResponse(), next);
  }
  return next.mock.calls.filter((args) => args.length > 0).length;
};

describe('limites communes aux routes du chat', () => {
  beforeEach(() => {
    clearRateLimitBuckets();
  });

  it('une conversation est arrêtée à sa limite, la suivante a la sienne', async () => {
    const limiter = createSessionLimiter();
    const { sessionLimit } = env.rateLimit;
    expect(await refusals(limiter, sessionLimit + 1, { params: { id: 'a' } })).toBe(1);
    expect(await refusals(limiter, 1, { params: { id: 'b' } })).toBe(0);
    expect(await refusals(createSessionLimiter(), 1, { params: { id: 'a' } })).toBe(0);
  });

  it('un compte est arrêté à sa limite, et chaque route garde son propre compteur', async () => {
    const { userLimit } = env.rateLimit;
    const visitor = { user: { id: 7 } };
    const limiter = createUserLimiter();
    expect(await refusals(limiter, userLimit + 1, visitor)).toBe(1);
    expect(await refusals(limiter, 1, { user: { id: 8 } })).toBe(0);
    expect(await refusals(createUserLimiter(), 1, visitor)).toBe(0);
  });
});
