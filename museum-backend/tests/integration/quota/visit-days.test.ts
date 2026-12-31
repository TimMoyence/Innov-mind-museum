import express from 'express';
import fc from 'fast-check';
import request from 'supertest';

import { User } from '@modules/auth/domain/user/user.entity';
import { createSessionRouter } from '@modules/chat/adapters/primary/http/routes/chat-session.route';
import { errorHandler } from '@shared/middleware/error.middleware';
import { setMonthlyQuotaRepo } from '@shared/middleware/monthly-session-quota.middleware';
import { PgMonthlyQuotaRepo } from '@shared/middleware/monthly-session-quota.repo.pg';
import { env } from '@src/config/env';
import { makeToken } from 'tests/helpers/auth/token.helpers';
import { makeUser } from 'tests/helpers/auth/user.fixtures';
import { resetRateLimits, stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';
import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';
import { waitFor } from 'tests/helpers/integration/wait-for';

import type { ChatService } from '@modules/chat/useCase/orchestration/chat.service';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const HOUR_MS = 3_600_000;
const DAY_HOURS = 24;
const FREE_DAYS = 3;
const PER_MINUTE = 5;
const USER_ID = 1;

const createSession = jest.fn();

const setClock = (iso: string | number): void => {
  jest.useFakeTimers({
    now: new Date(iso),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
};

describeIntegration('VIS-1 · trois jours de visite gratuits par mois [vraie base]', () => {
  let harness: IntegrationHarness;
  const app = express();

  const open = () =>
    request(app)
      .post('/sessions')
      .set('Authorization', `Bearer ${makeToken({ sub: String(USER_ID) })}`)
      .send({});

  const openAt = async (iso: string | number): Promise<number> => {
    setClock(iso);
    return (await open()).status;
  };

  const users = () => harness.dataSource.getRepository(User);

  const countedDays = async (): Promise<number> =>
    (await users().findOneByOrFail({ id: USER_ID })).sessionsMonthCount;

  const visitor = async (overrides: Partial<User> = {}): Promise<void> => {
    await harness.reset();
    resetRateLimits();
    await users().save(makeUser({ id: USER_ID, tier: 'free', ...overrides }));
  };

  beforeAll(async () => {
    harness = await createIntegrationHarness();
    harness.scheduleStop();
    setMonthlyQuotaRepo(new PgMonthlyQuotaRepo(harness.dataSource));
    const { userLimit } = env.rateLimit;
    env.rateLimit.userLimit = PER_MINUTE;
    app.use(express.json());
    app.use(createSessionRouter({ createSession } as unknown as ChatService));
    app.use(errorHandler);
    env.rateLimit.userLimit = userLimit;
  });

  beforeEach(async () => {
    createSession.mockReset().mockResolvedValue({ id: 'visite' });
    await visitor();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    setMonthlyQuotaRepo(null);
    stopRateLimitSweep();
  });

  it('VIS-1 · 5 conversations entre 10 h et 18 h → 1 jour compté', async () => {
    for (const hour of ['10', '12', '14', '16', '18']) {
      expect(await openAt(`2026-06-10T${hour}:00:00Z`)).toBe(201);
    }
    expect(await countedDays()).toBe(1);
  });

  it('VIS-1 · le lendemain, 9 h 59 reste le même jour et 10 h 00 en ouvre un autre', async () => {
    await openAt('2026-06-10T10:00:00Z');
    expect(await openAt('2026-06-11T09:59:59.999Z')).toBe(201);
    expect(await countedDays()).toBe(1);
    expect(await openAt('2026-06-11T10:00:00Z')).toBe(201);
    expect(await countedDays()).toBe(2);
  });

  it('VIS-1 · le 3e jour accepte encore des conversations, le 4e est refusé', async () => {
    for (const day of ['10', '12', '14']) {
      expect(await openAt(`2026-06-${day}T10:00:00Z`)).toBe(201);
    }
    expect(await openAt('2026-06-14T15:00:00Z')).toBe(201);

    setClock('2026-06-15T10:00:00Z');
    const refused = await open();

    expect(refused.status).toBe(402);
    expect(refused.body).toMatchObject({
      code: 'QUOTA_EXCEEDED',
      currentCount: FREE_DAYS,
      limit: FREE_DAYS,
      resetAt: '2026-07-01T00:00:00.000Z',
    });
    expect(createSession).toHaveBeenCalledTimes(4);
  });

  it('VIS-1 · un jour ouvert le 31 à 20 h couvre le 1er à 10 h, sans compter dans le nouveau mois', async () => {
    for (const day of ['20', '25', '31']) await openAt(`2026-05-${day}T20:00:00Z`);

    expect(await openAt('2026-06-01T10:00:00Z')).toBe(201);
    for (const day of ['02', '04', '06']) {
      expect(await openAt(`2026-06-${day}T10:00:00Z`)).toBe(201);
    }
    expect(await openAt('2026-06-08T10:00:00Z')).toBe(402);
  });

  it('VIS-1 · un compte à 3 conversations avant la mise en ligne repart avec ses 3 jours', async () => {
    await visitor({ sessionsMonthCount: 3 });

    for (const day of ['10', '12', '14']) {
      expect(await openAt(`2026-06-${day}T10:00:00Z`)).toBe(201);
    }
    expect(await openAt('2026-06-16T10:00:00Z')).toBe(402);
  });

  it('VIS-1 · un compte premium n’a aucune limite', async () => {
    await visitor({ tier: 'premium' });

    for (const day of ['10', '12', '14', '16', '18']) {
      expect(await openAt(`2026-06-${day}T10:00:00Z`)).toBe(201);
    }
    expect(await countedDays()).toBe(0);
  });

  it('VIS-1 · trop de demandes en une minute → 429, aucun jour de plus', async () => {
    setClock('2026-06-10T10:00:00Z');
    for (let sent = 0; sent < PER_MINUTE; sent += 1) expect((await open()).status).toBe(201);

    expect((await open()).status).toBe(429);
    expect(await countedDays()).toBe(1);
    expect(createSession).toHaveBeenCalledTimes(PER_MINUTE);
  });

  it('VIS-1 · une panne à l’ouverture ne perd ni ce jour, ni le compte des précédents', async () => {
    await openAt('2026-06-10T10:00:00Z');
    await openAt('2026-06-12T10:00:00Z');
    createSession.mockRejectedValueOnce(new Error('base indisponible'));

    expect(await openAt('2026-06-14T10:00:00Z')).toBe(500);
    jest.useRealTimers();
    await waitFor(async () => {
      expect(await countedDays()).toBe(2);
    });

    expect(await openAt('2026-06-16T10:00:00Z')).toBe(201);
    expect(await openAt('2026-06-18T10:00:00Z')).toBe(402);
  });

  it('VIS-1 · une panne pendant un jour déjà ouvert laisse ce jour ouvert et compté', async () => {
    await openAt('2026-06-10T10:00:00Z');
    createSession.mockRejectedValueOnce(new Error('base indisponible'));

    expect(await openAt('2026-06-10T12:00:00Z')).toBe(500);
    expect(await openAt('2026-06-10T14:00:00Z')).toBe(201);
    expect(await countedDays()).toBe(1);
  });

  it('VIS-1 · des ouvertures simultanées n’ouvrent qu’un jour', async () => {
    setClock('2026-06-10T10:00:00Z');
    const statuses = (await Promise.all([open(), open(), open(), open()])).map((r) => r.status);

    expect(statuses).toEqual([201, 201, 201, 201]);
    expect(await countedDays()).toBe(1);
  });

  it('VIS-1 · quel que soit le rythme, au plus 3 jours de 24 h s’ouvrent par mois', async () => {
    const start = Date.parse('2026-05-15T00:00:00Z');
    const monthOf = (at: number): string => new Date(at).toISOString().slice(0, 7);

    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: 1, max: 5 * DAY_HOURS }), { minLength: 1, maxLength: 14 }),
        async (gaps) => {
          await visitor();
          let at = start;
          let openedAt = Number.NEGATIVE_INFINITY;
          const daysByMonth = new Map<string, number>();
          for (const gap of gaps) {
            at += gap * HOUR_MS;
            const used = daysByMonth.get(monthOf(at)) ?? 0;
            const isOpen = at - openedAt < DAY_HOURS * HOUR_MS;
            const isAccepted = isOpen || used < FREE_DAYS;
            if (!isOpen && isAccepted) {
              openedAt = at;
              daysByMonth.set(monthOf(at), used + 1);
            }
            expect(await openAt(at)).toBe(isAccepted ? 201 : 402);
          }
        },
      ),
      { numRuns: 25 },
    );
  });
});
