import express from 'express';
import request from 'supertest';

import { createCompareRouter } from '@modules/chat/adapters/primary/http/routes/chat-compare.route';
import { createMediaRouter } from '@modules/chat/adapters/primary/http/routes/chat-media.route';
import { bySession } from '@shared/middleware/rate-limit.middleware';
import { env } from '@src/config/env';
import { makeToken } from 'tests/helpers/auth/token.helpers';
import { makePartialRequest } from 'tests/helpers/http/express-mock.helpers';
import { resetRateLimits, stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { ChatService } from '@modules/chat/useCase/orchestration/chat.service';

const limits = { ...env.rateLimit };

const app = express();
app.use(express.json());
env.rateLimit.sessionLimit = 2;
env.rateLimit.userLimit = 4;
app.use(
  createCompareRouter({
    compareImageUseCase: jest.fn(),
    verifySessionAccess: jest.fn(),
    consentChecker: { isGranted: () => Promise.resolve(true) },
  }),
);
app.use(
  createMediaRouter({} as ChatService, undefined, { isGranted: () => Promise.resolve(true) }),
);

const as = (userId: number) => `Bearer ${makeToken({ sub: String(userId) })}`;

const isLimited = async (
  path: string,
  userId: number,
  forged: { header?: string; sessionId?: string } = {},
): Promise<boolean> => {
  const response = await request(app)
    .post(path)
    .set('Authorization', as(userId))
    .set(forged.header ? { 'x-session-id': forged.header } : {})
    .send(forged.sessionId ? { sessionId: forged.sessionId } : {});
  return response.status === 429;
};

describe('Intrusion · contourner la limite par conversation', () => {
  beforeEach(() => {
    resetRateLimits();
  });

  afterAll(() => {
    Object.assign(env.rateLimit, limits);
    stopRateLimitSweep();
  });

  it('LIMITE-1 · la clé vient de l’adresse, jamais d’un en-tête ni du corps', () => {
    const forged = (value: string) =>
      bySession(
        makePartialRequest({
          ip: '203.0.113.9',
          params: {},
          body: { sessionId: value },
          headers: { 'x-session-id': value },
        }),
      );
    expect(forged('a')).toBe(forged('b'));
    expect(bySession(makePartialRequest({ params: { id: 'conv-1' } }))).toBe('session:conv-1');
  });

  it.each(['/compare', '/messages/m-1/tts'])(
    'LIMITE-1 · %s : un seul compteur par compte, quoi qu’envoie le client',
    async (path) => {
      const attempts: boolean[] = [];
      for (let i = 0; i < 5; i += 1) {
        attempts.push(await isLimited(path, 1, { header: `h-${i}`, sessionId: `s-${i}` }));
      }
      expect(attempts).toEqual([false, false, false, false, true]);
    },
  );

  it.each(['/compare', '/messages/m-1/tts'])(
    'LIMITE-1 · %s : deux comptes du même Wi-Fi ne se bloquent pas',
    async (path) => {
      const attempts: boolean[] = [];
      for (const userId of [1, 1, 2, 2]) attempts.push(await isLimited(path, userId));
      expect(attempts).toEqual([false, false, false, false]);
    },
  );
});
