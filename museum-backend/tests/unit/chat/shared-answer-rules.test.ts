import { LlmCacheServiceImpl, isSharedAnswer } from '@modules/chat/useCase/llm/llm-cache.service';
import { isLocationReceived } from '@modules/chat/useCase/location-resolver';
import { memoryPromptKey } from '@modules/chat/useCase/memory/user-memory.service';
import {
  __setIdempotencyStoreForTest,
  configureIdempotency,
  forgetReplies,
  remember,
  repliesPrefix,
} from '@modules/chat/useCase/message/idempotency.store';
import { answerSettings } from '@modules/chat/useCase/message/llm-cache-input.helper';
import { PersonalAnswers } from '@modules/chat/useCase/message/personal-answers';
import { SharedAnswers } from '@modules/chat/useCase/message/shared-answers';
import { forgetVisit, speechPrefix } from '@modules/chat/useCase/session/session-cache';
import { freshUntil } from '@modules/knowledge-extraction/domain/web-page/page-freshness';
import { keepUnlessErased } from '@shared/cache/keep-unless-erased';
import { isLlmCostRefunded, refundLlmCost } from '@shared/middleware/llm-cost-guard.middleware';
import { unreadableTerm } from '@shared/security/unreadable-term';
import { InMemoryCacheService } from 'tests/helpers/cache/inMemoryCacheService';
import { makeMessage, makeSession } from 'tests/helpers/chat/message.fixtures';
import { setClock } from 'tests/helpers/clock';

import type { LlmCacheKeyInput } from '@modules/chat/useCase/llm/llm-cache.types';
import type { LocationResolver } from '@modules/chat/useCase/location-resolver';
import type { PrepareReady } from '@modules/chat/useCase/orchestration/prepare-message.pipeline';
import type { Response } from 'express';

const OUTPUT = { text: 'Léonard de Vinci.', metadata: {}, degraded: false };
const MINUTE = 60_000;

const keyInput = (overrides: Partial<LlmCacheKeyInput> = {}): LlmCacheKeyInput => ({
  model: 'modèle',
  userId: 'anon',
  systemSection: 'chat-default',
  locale: 'fr',
  prompt: 'qui a peint la joconde ?',
  ...overrides,
});

const openedBy = (ownerId: number): PrepareReady => ({
  kind: 'ready',
  session: makeSession({ id: 'visite', museumMode: false }),
  history: [makeMessage({ role: 'user' })],
  ownerId,
  requestedLocale: 'fr',
  knowledge: {
    localKnowledgeBlock: '',
    routerFacts: [],
    routerSource: 'none',
    foundPages: [],
    givenPages: [],
    answeredFromMemory: false,
  },
});

describe('the cache of shared answers', () => {
  beforeEach(() => {
    setClock('2027-01-04T20:00:00.000Z');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const today = keyInput({ sharedOn: '2027-01-04', museumContext: { museumId: 3 } });

  it('names the museum and the day, never the visitor', () => {
    const service = new LlmCacheServiceImpl(new InMemoryCacheService());
    const shared = service.computeKey(today);

    expect(shared).toMatch(/^llm:v6:shared:3:2027-01-04:[0-9a-f]{32}$/);
    expect(isSharedAnswer(shared)).toBe(true);
    expect(isSharedAnswer(service.computeKey(keyInput({ userId: 7 })))).toBe(false);
  });

  it.each([
    ['until midnight UTC', undefined, 4 * 3600],
    ['until the facts expire, when it is sooner', '2027-01-04T21:00:00.000Z', 3600],
    ['until midnight, when the facts last longer', '2027-02-04T00:00:00.000Z', 4 * 3600],
  ])('keeps an answer %s', async (_case, limit, seconds) => {
    const cache = new InMemoryCacheService();
    const set = jest.spyOn(cache, 'set');
    await new LlmCacheServiceImpl(cache).store(today, OUTPUT, limit ? new Date(limit) : undefined);

    expect(set).toHaveBeenCalledWith(expect.any(String), OUTPUT, seconds);
  });

  it.each([
    ['of yesterday', keyInput({ sharedOn: '2027-01-03' }), undefined],
    ['whose facts are over', today, new Date('2027-01-04T19:59:59.000Z')],
  ])('keeps nothing %s', async (_case, input, limit) => {
    const cache = new InMemoryCacheService();
    await new LlmCacheServiceImpl(cache).store(input, OUTPUT, limit);
    expect(cache.kept()).toEqual([]);
  });

  it('gives back what was kept for the same question of another visitor', async () => {
    const llmCache = new LlmCacheServiceImpl(new InMemoryCacheService());
    const answers = new SharedAnswers({ llmCache });
    const asked = await answers.questionOf(openedBy(7), { text: 'Qui  a peint ?' }, 7);
    const again = await answers.questionOf(openedBy(8), { text: 'qui a peint ?' }, 8);
    const answer = { output: OUTPUT, givenPages: [], answeredFromMemory: true };
    if (!asked || !again) throw new Error('question to share');

    expect(await answers.find(again)).toBeNull();
    await answers.keep(asked, answer);
    expect(await answers.find(again)).toEqual(answer);
  });

  it('keeps a personal answer for its visitor only, and never a fallback', async () => {
    const answers = new PersonalAnswers(new LlmCacheServiceImpl(new InMemoryCacheService()));
    const turn = { input: { text: 'Qui a peint ?' }, audit: {} };
    const [own, other] = [7, 8].map((id) => answers.questionOf(openedBy(id), 'Qui ?', turn));
    if (!own || !other) throw new Error('question to keep');

    const isStillThere = () => Promise.resolve(true);
    await answers.keep(own, { ...OUTPUT, degraded: true }, isStillThere);
    expect(await answers.find(own)).toBeNull();
    await answers.keep(own, OUTPUT, isStillThere);
    expect(await answers.find(own)).toEqual(OUTPUT);
    expect(await answers.find(other)).toBeNull();
    expect(new PersonalAnswers().questionOf(openedBy(7), 'Qui ?', turn)).toBeNull();
  });

  it('takes the museum mode of the conversation when the message says nothing', () => {
    const session = makeSession({ museumMode: true, intent: 'walk' });
    expect(answerSettings(session, {})).toMatchObject({
      museumMode: true,
      systemSection: 'chat-walk',
    });
    expect(answerSettings(session, { context: { museumMode: false } }).museumMode).toBe(false);
  });
});

describe('what the guide receives of a position', () => {
  const resolver = {} as LocationResolver;
  const answering = (granted: boolean) => ({
    userId: 7,
    consentChecker: { isGranted: () => Promise.resolve(granted) },
  });
  const HERE = 'lat:48.8606,lng:2.3376';

  it.each([
    ['nothing sent', undefined, answering(true), false],
    ['a place written freely', 'Bordeaux', answering(false), true],
    ['coordinates refused', HERE, answering(false), false],
    ['coordinates granted', HERE, answering(true), true],
    [
      'an unreadable agreement',
      HERE,
      { userId: 7, consentChecker: { isGranted: () => Promise.reject(new Error('panne')) } },
      false,
    ],
  ])('%s', async (_case, location, options, received) => {
    expect(await isLocationReceived(resolver, location, options)).toBe(received);
  });

  it('receives no coordinates without a resolver', async () => {
    expect(await isLocationReceived(undefined, HERE, answering(true))).toBe(false);
  });
});

describe('the end of freshness', () => {
  const readAt = new Date('2027-01-04T10:00:00.000Z');

  it.each([
    ['openingHours', '2027-01-11T10:00:00.000Z'],
    ['admissionFees', '2027-01-11T10:00:00.000Z'],
    ['currentExhibitions', '2027-01-11T10:00:00.000Z'],
    ['artist', '2027-04-04T10:00:00.000Z'],
  ])('%s', (field, expected) => {
    expect(freshUntil(field, readAt).toISOString()).toBe(expected);
  });
});

describe('a searched term', () => {
  it('is unreadable, and the same whatever its capitals and its margins', () => {
    const kept = unreadableTerm(' Mona Lisa ');
    expect(kept).toMatch(/^[0-9a-f]{64}$/);
    expect(kept).toBe(unreadableTerm('mona lisa'));
    expect(kept).not.toBe(unreadableTerm('mona  lisa'));
  });
});

describe('the cost of a response', () => {
  it('is given back at once, and remembered for a repeated request', () => {
    const refund = jest.fn();
    const res = { locals: { refundLlmCost: refund } } as unknown as Response;
    expect(isLlmCostRefunded(res)).toBe(false);
    refundLlmCost(res);
    expect(refund).toHaveBeenCalledTimes(1);
    expect(isLlmCostRefunded(res)).toBe(true);
  });

  it('needs no counter', () => {
    const res = { locals: {} } as unknown as Response;
    expect(() => {
      refundLlmCost(res);
    }).not.toThrow();
  });
});

describe('forgetting a visit', () => {
  afterEach(() => {
    __setIdempotencyStoreForTest(null);
  });

  const keepReply = async (userId: number) =>
    await remember(`${repliesPrefix(userId)}visite:q1`, () => Promise.resolve('réponse'));
  const isForgotten = async (userId: number) =>
    (await remember(`${repliesPrefix(userId)}visite:q1`, () => Promise.resolve('neuve'))) ===
    'neuve';

  it.each([
    ['in memory', undefined],
    ['in the cache', new InMemoryCacheService()],
  ])('forgets the replies of this visitor only, %s', async (_case, cache) => {
    configureIdempotency({ cache });
    for (const userId of [7, 77]) await keepReply(userId);
    await forgetReplies(7);

    expect(await isForgotten(77)).toBe(false);
    expect(await isForgotten(7)).toBe(true);
    expect(repliesPrefix(undefined)).toBe('idem:anon:');
  });

  it.each([
    ['is still there', () => Promise.resolve(true), true],
    ['is gone', () => Promise.resolve(false), false],
    ['cannot be checked', () => Promise.reject(new Error('base coupée')), false],
  ])('keeps what it wrote only if the visit %s', async (_case, isStillThere, isKept) => {
    const cache = new InMemoryCacheService();
    const write = async () => {
      await cache.set('k', 'texte');
    };

    expect(await keepUnlessErased(cache, 'k', write, isStillThere)).toBe(isKept);
    expect(await cache.get('k')).toBe(isKept ? 'texte' : null);
  });

  it('removes pages, answers, voices, memory and replies, and nothing of the others', async () => {
    const cache = new InMemoryCacheService();
    configureIdempotency({ cache });
    const visit = '7d9f6c1e-3b0a-4c55-9a53-0d2b7f1f5a10';
    const own = [
      `session:${visit}:first:20`,
      'sessions:user:7:first:20',
      'llm:v6:generic:none:7:abc',
      `${speechPrefix('m1')}alloy`,
      memoryPromptKey(7),
    ];
    const others = [
      'sessions:user:77:first:20',
      'llm:v6:shared:none:2027-01-04:abc',
      `${speechPrefix('m2')}alloy`,
      memoryPromptKey(77),
    ];
    for (const key of [...own, ...others]) await cache.set(key, 'texte', MINUTE);
    await keepReply(7);

    await forgetVisit(cache, 7, {
      conversations: [visit],
      cachedAnswers: ['llm:v6:generic:none:7:abc'],
      answers: ['m1'],
    });

    const left = new Set(cache.kept().map(({ key }) => key));
    expect(left).toEqual(new Set(others));
  });
});
