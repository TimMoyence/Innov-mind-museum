import fc from 'fast-check';

import { GUEST_QUESTIONS } from '@modules/auth/domain/guest/guest-trial';
import {
  _resetLlmCostCounter,
  setLlmCostCounter,
} from '@shared/middleware/llm-cost-guard.middleware';
import { env } from '@src/config/env';
import { GuestBench, guideAnswer, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { resetRateLimits, stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';
import { InMemoryLlmCostCounter } from 'tests/helpers/llm-cost-guard/in-memory-llm-cost-counter';

import type { FrictionScope } from '@modules/chat/useCase/guardrail/guardrail-friction.store';
import type { Response } from 'supertest';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const WHO = 'Qui a peint la Joconde ?';
const PAID = 0.006;

describeIntegration('PAR-2 · a shared answer counts but costs nothing [vraie base]', () => {
  let bench: GuestBench;
  let counter: InMemoryLlmCostCounter;
  const paused = new Set<number>();
  const { killSwitch } = env.llm.costGuard;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    paused.clear();
    await bench.reset({
      frictionStore: {
        recordStrike: () => Promise.resolve(),
        count: () => Promise.resolve(0),
        armCoolDown: () => Promise.resolve(),
        reset: () => Promise.resolve(),
        isCoolingDown: (scope: FrictionScope) =>
          Promise.resolve(scope.kind === 'user' && paused.has(scope.userId)),
      },
    });
    let given = 0;
    bench.generate.mockImplementation(() => {
      given += 1;
      return Promise.resolve({ ...guideAnswer(), text: `Le peintre numéro ${String(given)}.` });
    });
    counter = new InMemoryLlmCostCounter();
    setLlmCostCounter(counter);
  });

  afterEach(() => {
    env.llm.costGuard.killSwitch = killSwitch;
    _resetLlmCostCounter();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const today = () => new Date().toISOString().slice(0, 10);

  const spentBy = async ({ user }: GuestSession): Promise<number> => {
    await new Promise<void>((resolve) => setImmediate(resolve));
    return await counter.get(String(user.id), today());
  };

  const questionsOf = async ({ user }: GuestSession): Promise<number> => {
    const [{ used }] = await bench.harness.dataSource.query<{ used: number }[]>(
      'SELECT guest_questions AS used FROM users WHERE id = $1',
      [user.id],
    );
    return used;
  };

  const first = async (session: GuestSession, key: string, text = WHO): Promise<Response> =>
    await bench.ask(session, await bench.converse(session), key, text);

  const textOf = ({ body }: Response): string =>
    (body as { message: { text: string } }).message.text;

  const codeOf = ({ body }: Response): string => (body as { error: { code: string } }).error.code;

  const shareOne = async (): Promise<string> => {
    const donor = await bench.open();
    const given = await first(donor, 'don');
    expect(given.status).toBe(201);
    expect(await spentBy(donor)).toBeCloseTo(PAID, 10);
    return textOf(given);
  };

  it('PAR-2 · one more question of the trial, 0 dollar, nothing new in the response', async () => {
    const shared = await shareOne();
    const guest = await bench.open();
    await first(guest, 'q1', 'Parlez-moi de la peinture flamande.');
    expect([await questionsOf(guest), await spentBy(guest)]).toEqual([1, PAID]);

    const received = await first(guest, 'q2');
    const message = { id: expect.any(String), role: 'assistant', createdAt: expect.any(String) };

    expect([received.status, textOf(received)]).toEqual([201, shared]);
    expect(received.body).toEqual({
      sessionId: expect.any(String),
      message: { ...message, text: shared },
      metadata: expect.any(Object),
    });
    expect(await questionsOf(guest)).toBe(2);
    expect(await spentBy(guest)).toBeCloseTo(PAID, 10);
    expect(bench.generate).toHaveBeenCalledTimes(2);
  });

  it('PAR-2 · the same request sent again stays free and counts once', async () => {
    await shareOne();
    const guest = await bench.open();
    const conversation = await bench.converse(guest);
    const received = await bench.ask(guest, conversation, 'q1', WHO);
    const again = await bench.ask(guest, conversation, 'q1', WHO);

    expect(again.body).toEqual(received.body);
    expect([await questionsOf(guest), await spentBy(guest)]).toEqual([1, 0]);
  });

  it('PAR-2 · shared answers in a row never go beyond the questions of the trial', async () => {
    await shareOne();
    const guest = await bench.open();
    const statuses: number[] = [];
    for (let rank = 0; rank < GUEST_QUESTIONS + 2; rank += 1) {
      statuses.push((await first(guest, `q${String(rank)}`)).status);
    }

    expect(statuses).toEqual([201, 201, 201, 403, 403]);
    expect(await questionsOf(guest)).toBe(GUEST_QUESTIONS);
    expect(bench.generate).toHaveBeenCalledTimes(1);
  });

  it('PAR-2 · an exhausted budget and the emergency stop refuse it, the budget before the trial', async () => {
    await shareOne();
    const guest = await bench.open();
    const conversation = await bench.converse(guest);
    counter.seed(String(guest.user.id), today(), env.llm.costGuard.userDailyCapUsd);
    await bench.harness.dataSource.query('UPDATE users SET guest_questions = $2 WHERE id = $1', [
      guest.user.id,
      GUEST_QUESTIONS,
    ]);

    const capped = await bench.ask(guest, conversation, 'q1', WHO);
    expect([capped.status, codeOf(capped)]).toEqual([429, 'LLM_USER_DAILY_CAP_EXCEEDED']);

    env.llm.costGuard.killSwitch = true;
    const stopped = await bench.ask(guest, conversation, 'q2', WHO);
    expect([stopped.status, codeOf(stopped)]).toEqual([429, 'LLM_KILL_SWITCH_ACTIVE']);

    env.llm.costGuard.killSwitch = killSwitch;
    counter.seed(String(guest.user.id), today(), 0);
    const ended = await bench.ask(guest, conversation, 'q3', WHO);
    expect([ended.status, codeOf(ended)]).toEqual([403, 'GUEST_LIMIT_REACHED']);
  });

  it('PAR-2 · a paused visitor gets the refusal of the pause, at its usual price', async () => {
    const shared = await shareOne();
    const guest = await bench.open();
    paused.add(guest.user.id);
    const refused = await first(guest, 'q1');
    const other = await first(guest, 'q2', 'Parlez-moi de la peinture flamande.');

    expect([refused.status, textOf(refused)]).toEqual([201, textOf(other)]);
    expect(textOf(refused)).not.toBe(shared);
    expect(await spentBy(guest)).toBeCloseTo(2 * PAID, 10);
    expect(bench.generate).toHaveBeenCalledTimes(1);

    paused.clear();
    expect(textOf(await first(guest, 'q3'))).toBe(shared);
  });

  it('PAR-2 · the budget grows by 0.006 dollar per paid answer, never less, never more', async () => {
    await shareOne();
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.boolean(), { minLength: 1, maxLength: GUEST_QUESTIONS }),
        fc.constantFrom(0, 0.0125, 0.1),
        async (sharing, already) => {
          resetRateLimits();
          const guest = await bench.open();
          counter.seed(String(guest.user.id), today(), already);
          let paid = 0;
          for (const [rank, isShared] of sharing.entries()) {
            const own = `Parlez-moi du tableau numéro ${String(rank)} de la salle ${String(guest.user.id)}.`;
            await first(guest, `q${String(rank)}`, isShared ? WHO : own);
            if (!isShared) paid += 1;
            expect(await spentBy(guest)).toBeCloseTo(already + paid * PAID, 10);
          }
          expect(await questionsOf(guest)).toBe(sharing.length);
        },
      ),
      { numRuns: 12 },
    );
  });
});
