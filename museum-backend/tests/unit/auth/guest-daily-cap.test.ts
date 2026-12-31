import fc from 'fast-check';
import request from 'supertest';

import { RefreshTokenRepositoryPg } from '@modules/auth/adapters/secondary/pg/refresh-token.repository.pg';
import { guestRepository } from '@modules/auth/useCase';
import { consentRequired, invalidInput, notFound } from '@shared/errors/app.error';
import { createApp } from '@src/app';
import { makeToken } from 'tests/helpers/auth/token.helpers';
import { makeUser } from 'tests/helpers/auth/user.fixtures';
import { installSiteCounter } from 'tests/helpers/chat/site-question.fixtures';
import { resetRateLimits, stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { ChatService } from '@modules/chat/useCase/orchestration/chat.service';
import type { UserJwtPayload } from '@shared/types/auth/user-jwt-payload';

const ACCOUNT_ID = 999;
const PER_DAY = 1_000;
const PER_GUEST = 3;
const PER_NETWORK = 60;
const VISITOR_NETWORK = '203.0.113.7';
const FULL = { error: { code: 'GUEST_TRIAL_FULL' } };
const ANSWER = {
  sessionId: 's',
  message: { id: 'm', role: 'assistant', text: 'ok' },
  metadata: {},
};

describe('ESS-3 · les plafonds communs des essais', () => {
  let counter: ReturnType<typeof installSiteCounter>;
  let taken: Map<number, number>;
  const postMessage = jest.fn();
  const open = jest.spyOn(guestRepository, 'open');

  const app = createApp({
    healthCheck: async () => ({ database: 'up' }),
    chatService: { postMessage } as unknown as ChatService,
    sessionReader: async (session): Promise<UserJwtPayload> =>
      session.id === ACCOUNT_ID ? session : Object.assign({}, session, { guest: true }),
  });

  const reset = (): void => {
    resetRateLimits();
    counter = installSiteCounter();
    taken = new Map();
  };

  beforeEach(() => {
    reset();
    postMessage.mockReset().mockResolvedValue(ANSWER);
    open.mockReset().mockImplementation(async () => makeUser({ id: 7, email: 'essai@test.dev' }));
    jest.spyOn(RefreshTokenRepositoryPg.prototype, 'insert').mockImplementation(
      async (input) =>
        await Promise.resolve({
          ...input,
          id: 'jeton',
          rotatedAt: null,
          revokedAt: null,
          reuseDetectedAt: null,
          replacedByTokenId: null,
          createdAt: new Date(),
        }),
    );
    jest.spyOn(guestRepository, 'takeQuestion').mockImplementation(async (id) => {
      const asked = taken.get(id) ?? 0;
      if (asked >= PER_GUEST) return await Promise.resolve(false);
      taken.set(id, asked + 1);
      return true;
    });
    jest.spyOn(guestRepository, 'returnQuestion').mockImplementation(async (id) => {
      taken.set(id, (taken.get(id) ?? 0) - 1);
      await Promise.resolve();
    });
  });

  afterAll(() => {
    jest.restoreAllMocks();
    stopRateLimitSweep();
  });

  const ask = (visitor: number, ip = '203.0.113.7') =>
    request(app)
      .post('/api/chat/sessions/s/messages')
      .set('Authorization', `Bearer ${makeToken({ sub: String(visitor) })}`)
      .set('X-Forwarded-For', ip)
      .send({ text: 'Qui a peint ce tableau ?' });

  const tryOpen = (ip: string, body: object = { ageConfirmed: true }) =>
    request(app).post('/api/auth/guest').set('X-Forwarded-For', ip).send(body);

  const sharedQuestionKeys = (): string[] =>
    [...counter.counts.keys()].filter((key) => key.includes('guest-question'));

  const alreadyAsked = (questions: number): void => {
    for (const key of sharedQuestionKeys()) counter.counts.set(key, questions);
  };

  it('ESS-3 · la 1 000e question du jour a sa réponse, la 1 001e est refusée et rendue', async () => {
    await ask(1);
    alreadyAsked(PER_DAY - 1);

    expect((await ask(2)).status).toBe(201);
    const refused = await ask(3);

    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject(FULL);
    expect(taken.get(3)).toBe(0);
    expect(postMessage).toHaveBeenCalledTimes(2);
    expect((await ask(ACCOUNT_ID)).status).toBe(201);
  });

  it('ESS-3 · la 4e question d’un essai n’entame pas les 1 000, et passe avant le plafond commun', async () => {
    for (let turn = 0; turn < PER_GUEST; turn += 1) await ask(1);
    expect(sharedQuestionKeys()).toHaveLength(1);

    const fourth = await ask(1);
    expect(fourth.body).toMatchObject({ error: { code: 'GUEST_LIMIT_REACHED' } });
    expect(counter.counts.get(sharedQuestionKeys()[0])).toBe(PER_GUEST);

    alreadyAsked(PER_DAY);
    expect((await ask(1)).body).toMatchObject({ error: { code: 'GUEST_LIMIT_REACHED' } });
  });

  it.each([
    ['envoi mal formé', 400, () => postMessage.mockRejectedValueOnce(invalidInput('text'))],
    [
      'conversation inconnue',
      404,
      () => postMessage.mockRejectedValueOnce(notFound('Chat session not found')),
    ],
    ['accord manquant', 403, () => postMessage.mockRejectedValueOnce(consentRequired())],
    [
      'accord manquant en texte',
      201,
      () =>
        postMessage.mockResolvedValueOnce({
          ...ANSWER,
          metadata: { refusalReason: 'consent_required' },
        }),
    ],
  ])(
    'ESS-3 · %s : l’IA n’est pas appelée, les 1 000 restent entiers',
    async (_cas, status, arrange) => {
      await ask(1);
      alreadyAsked(PER_DAY - 1);
      arrange();

      expect((await ask(2)).status).toBe(status);

      expect(counter.counts.get(sharedQuestionKeys()[0])).toBe(PER_DAY - 1);
      expect(taken.get(2)).toBe(0);
      expect((await ask(3)).status).toBe(201);
    },
  );

  it.each([
    ['panne', () => postMessage.mockRejectedValueOnce(new Error('panne'))],
    ['réponse de repli', () => postMessage.mockResolvedValueOnce({ ...ANSWER, degraded: true })],
  ])('ESS-3 · %s : question rendue au visiteur, comptée dans les 1 000', async (_cas, arrange) => {
    await ask(1);
    alreadyAsked(PER_DAY - 1);
    arrange();
    await ask(2);

    expect(taken.get(2)).toBe(0);
    expect((await ask(3)).body).toMatchObject(FULL);
  });

  it('ESS-3 · à minuit UTC, le compteur commun repart de zéro', async () => {
    await ask(1);
    alreadyAsked(PER_DAY);
    expect((await ask(2)).status).toBe(403);

    jest.useFakeTimers({
      now: Date.now() + 24 * 60 * 60 * 1000,
      doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'],
    });
    expect((await ask(2)).status).toBe(201);
    jest.useRealTimers();
  });

  it('ESS-3 · compteur indisponible → essai refusé, jamais sans plafond ; un compte passe', async () => {
    counter.state.down = true;

    const refused = await ask(1);
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject(FULL);
    expect(taken.get(1)).toBe(0);
    expect(postMessage).not.toHaveBeenCalled();
    expect((await tryOpen('203.0.113.9')).body).toMatchObject(FULL);
    expect(open).not.toHaveBeenCalled();
    expect((await ask(ACCOUNT_ID)).status).toBe(201);
  });

  it('ESS-3 · 60 essais par réseau et par jour, le 61e est refusé sans créer de visiteur', async () => {
    for (let visitor = 0; visitor < PER_NETWORK; visitor += 1) {
      expect((await tryOpen('203.0.113.7')).status).toBe(201);
    }
    const refused = await tryOpen('203.0.113.7');

    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject(FULL);
    expect(open).toHaveBeenCalledTimes(PER_NETWORK);
    expect((await tryOpen(`::ffff:${VISITOR_NETWORK}`)).status).toBe(403);
    expect((await tryOpen('203.0.113.8')).status).toBe(201);
  });

  it('ESS-3 · un réseau IPv6 est un seul réseau, quelle que soit l’adresse', async () => {
    for (let visitor = 1; visitor <= PER_NETWORK; visitor += 1) {
      await tryOpen(`2001:db8:1:2::${visitor.toString(16)}`);
    }
    expect((await tryOpen('2001:db8:1:2:ffff::1')).status).toBe(403);
    expect((await tryOpen('2001:db8:1:3::1')).status).toBe(201);
  });

  it('ESS-3 · l’âge passe avant le réseau : un refus d’âge n’entame pas les 60', async () => {
    for (let visitor = 0; visitor < PER_NETWORK; visitor += 1) {
      expect((await tryOpen('203.0.113.7', {})).status).toBe(400);
    }
    expect((await tryOpen('203.0.113.7')).status).toBe(201);
  });

  it('ESS-3 · propriété : jamais plus de 1 000 réponses, jamais plus de 3 par essai', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 12 }),
        fc.array(fc.integer({ min: 0, max: 5 }), { maxLength: 6 }),
        async (left, questionsByGuest) => {
          reset();
          await ask(500);
          alreadyAsked(PER_DAY - left);
          postMessage.mockClear();
          for (const [index, questions] of questionsByGuest.entries()) {
            for (let turn = 0; turn < questions; turn += 1) await ask(index + 1);
          }
          const wanted = questionsByGuest.reduce(
            (sum, questions) => sum + Math.min(questions, PER_GUEST),
            0,
          );
          expect(postMessage).toHaveBeenCalledTimes(Math.min(left, wanted));
        },
      ),
      { numRuns: 25 },
    );
  });
});
