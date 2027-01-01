import request from 'supertest';

import { TypeOrmUserMemoryRepository } from '@modules/chat/adapters/secondary/persistence/userMemory.repository.typeorm';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { ChatMediaService } from '@modules/chat/useCase/audio/chat-media.service';
import {
  memoryPromptKey,
  UserMemoryService,
} from '@modules/chat/useCase/memory/user-memory.service';
import {
  configureIdempotency,
  forgetReplies,
  remember,
  repliesPrefix,
} from '@modules/chat/useCase/message/idempotency.store';
import { as, GuestBench, guideAnswer, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { createJpegWithExif } from 'tests/helpers/chat/image-fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { Response } from 'supertest';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const pause = () => {
  let release = (): void => undefined;
  let reached = (): void => undefined;
  const isReleased = new Promise<void>((resolve) => {
    release = resolve;
  });
  const isReached = new Promise<void>((resolve) => {
    reached = resolve;
  });
  const hold = async (): Promise<void> => {
    reached();
    await isReleased;
  };
  return {
    hold,
    isReached,
    release: () => {
      release();
    },
  };
};

const sent = async (call: PromiseLike<Response>): Promise<Response> => await call;

describeIntegration('PAR-3 · an erasure wins over what is being written [vraie base]', () => {
  let bench: GuestBench;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
    configureIdempotency({ cache: bench.cache });
  });

  afterAll(() => {
    configureIdempotency({});
    stopRateLimitSweep();
  });

  const erase = async (guest: GuestSession): Promise<void> => {
    await request(bench.app).delete('/api/auth/guest/conversations').set(as(guest)).expect(200);
  };

  const personalKeys = (): string[] =>
    bench.cache
      .kept()
      .map(({ key }) => key)
      .filter((key) => !key.startsWith('llm:v6:shared:'));

  const answered = async (): Promise<{ guest: GuestSession; conversation: string; id: string }> => {
    const guest = await bench.open();
    const conversation = await bench.converse(guest);
    const { body } = await bench.ask(guest, conversation, 'q1').expect(201);
    return { guest, conversation, id: (body as { message: { id: string } }).message.id };
  };

  it('PAR-3 · a visit erased while the guide answers keeps no personal answer', async () => {
    const { guest, conversation } = await answered();
    const writing = pause();
    bench.generate.mockImplementation(async () => {
      await writing.hold();
      return guideAnswer();
    });

    const asked = sent(bench.ask(guest, conversation, 'q2'));
    await writing.isReached;
    await erase(guest);
    writing.release();

    expect((await asked).status).toBeGreaterThanOrEqual(400);
    expect(personalKeys()).toEqual([]);
    expect(await bench.count('ChatMessage')).toBe(0);
  });

  it('PAR-3 · a photo whose visit is erased before its message leaves no file', async () => {
    const { guest, conversation } = await answered();
    const recording = pause();
    const persist = bench.repository.persistMessage.bind(bench.repository);
    jest.spyOn(bench.repository, 'persistMessage').mockImplementationOnce(async (message) => {
      await recording.hold();
      return await persist(message);
    });

    const asked = sent(bench.photo(guest, conversation, 'p', await createJpegWithExif()));
    await recording.isReached;
    expect(bench.photos.size).toBe(1);
    await erase(guest);
    recording.release();

    expect((await asked).status).toBeGreaterThanOrEqual(400);
    expect(bench.photos).toEqual(new Set());
  });

  it('PAR-3 · a message being recorded when the erasure starts is erased with its answer', async () => {
    const { guest, conversation } = await answered();
    const { dataSource } = bench.harness;
    const key = `llm:v6:generic:none:${String(guest.user.id)}:abc`;
    await bench.cache.set(key, 'réponse');
    const runner = dataSource.createQueryRunner();
    await runner.startTransaction();
    await runner.manager.save(
      runner.manager.create(ChatMessage, {
        role: 'assistant',
        text: 'réponse',
        cacheKey: key,
        session: { id: conversation },
      }),
    );

    const erasing = erase(guest);
    const isWaiting = async (): Promise<boolean> =>
      (await dataSource.query<unknown[]>('SELECT 1 FROM pg_locks WHERE NOT granted')).length > 0;
    while (!(await isWaiting())) await new Promise<void>((resolve) => setImmediate(resolve));
    await runner.commitTransaction();
    await runner.release();
    await erasing;

    expect(personalKeys()).toEqual([]);
    expect(await bench.count('ChatMessage')).toBe(0);
  });

  it('PAR-3 · a memory being written does not come back after the erasure', async () => {
    const memories = new TypeOrmUserMemoryRepository(bench.harness.dataSource);
    const userMemory = new UserMemoryService(memories, bench.cache);
    await bench.reset({ userMemory });
    const writing = pause();
    const recent = memories.getRecentSessionsForUser.bind(memories);
    jest.spyOn(memories, 'getRecentSessionsForUser').mockImplementation(async (...args) => {
      const found = await recent(...args);
      await writing.hold();
      return found;
    });
    const update = jest.spyOn(userMemory, 'updateAfterSession');
    bench.generate.mockResolvedValue({
      ...guideAnswer(),
      metadata: { detectedArtwork: { title: 'Les Époux Arnolfini', artist: 'Jan van Eyck' } },
    });

    const { guest } = await answered();
    await writing.isReached;
    await erase(guest);
    writing.release();
    await Promise.all(update.mock.results.map(({ value }) => value as Promise<void>));

    expect(update).toHaveBeenCalledTimes(1);
    expect(await bench.count('UserMemory')).toBe(0);
    expect(await userMemory.getMemoryForPrompt(guest.user.id)).toBe('');
  });

  it('PAR-3 · a memory is still written when nothing is erased', async () => {
    const memories = new TypeOrmUserMemoryRepository(bench.harness.dataSource);
    const userMemory = new UserMemoryService(memories, bench.cache);
    const { guest, conversation } = await answered();
    await userMemory.updateAfterSession(guest.user.id, null, conversation, 'fr');

    expect(await memories.getByUserId(guest.user.id)).toMatchObject({
      sessionCount: 1,
      lastSessionId: conversation,
    });
  });

  it('PAR-3 · a memory being read does not come back in the cache', async () => {
    const memories = new TypeOrmUserMemoryRepository(bench.harness.dataSource);
    const { guest } = await answered();
    await memories.upsert(guest.user.id, { sessionCount: 3, favoriteArtists: ['Monet'] });
    const reading = pause();
    const read = memories.getByUserId.bind(memories);
    jest.spyOn(memories, 'getByUserId').mockImplementationOnce(async (userId) => {
      const found = await read(userId);
      await reading.hold();
      return found;
    });

    const block = new UserMemoryService(memories, bench.cache).getMemoryForPrompt(guest.user.id);
    await reading.isReached;
    await erase(guest);
    reading.release();

    expect(await block).toContain('Monet');
    expect(await bench.cache.get(memoryPromptKey(guest.user.id))).toBeNull();
  });

  it.each(['the synthesis', 'the recording of the file'])(
    'PAR-3 · a voice erased during %s leaves neither cache nor file',
    async (moment) => {
      const { guest, id } = await answered();
      const speaking = pause();
      const files = new Set<string>();
      const isSaving = moment !== 'the synthesis';
      const speech = { audio: Buffer.from('voix'), contentType: 'audio/mpeg' };
      const deleted = pause();
      const media = new ChatMediaService({
        repository: bench.repository,
        cache: bench.cache,
        tts: {
          synthesize: async () => {
            if (!isSaving) await speaking.hold();
            return speech;
          },
        },
        audioStorage: {
          save: async () => {
            files.add('voix-1');
            if (isSaving) await speaking.hold();
            return 'voix-1';
          },
          getSignedReadUrl: () => Promise.resolve(null),
          deleteByRef: async (ref) => {
            files.delete(ref);
            deleted.release();
            await Promise.resolve();
          },
        },
      });

      const spoken = media.synthesizeSpeech(id, guest.user.id);
      await speaking.isReached;
      await erase(guest);
      speaking.release();

      expect(await spoken).toEqual(speech);
      if (isSaving) await deleted.hold();
      expect(files).toEqual(new Set());
      expect(personalKeys()).toEqual([]);
    },
  );

  it.each([
    ['a conversation', (id: string) => `/api/chat/sessions/${id}`],
    ['the notebook', () => '/api/chat/sessions'],
  ] as const)('PAR-3 · %s being read does not come back in the cache', async (_case, path) => {
    const { guest, conversation } = await answered();
    const reading = pause();
    const set = bench.cache.set.bind(bench.cache);
    jest.spyOn(bench.cache, 'set').mockImplementation(async (key, ...rest) => {
      if (key.startsWith('session')) await reading.hold();
      await set(key, ...rest);
    });

    const opened = sent(request(bench.app).get(path(conversation)).set(as(guest)));
    await reading.isReached;
    await erase(guest);
    reading.release();
    await opened;

    expect(personalKeys()).toEqual([]);
  });

  it('PAR-3 · a reply in progress is not kept once the visitor is forgotten', async () => {
    const replying = pause();
    const replyOf = async (userId: number) =>
      await remember(`${repliesPrefix(userId)}visite:q1`, async () => {
        await replying.hold();
        return 'réponse';
      });
    const replies = Promise.all([replyOf(7), replyOf(77)]);
    await replying.isReached;
    await forgetReplies(7);
    replying.release();
    await replies;

    expect(personalKeys()).toEqual(['idempotency:result:idem:77:visite:q1']);
    await replyOf(7);
    expect(personalKeys()).toHaveLength(2);
  });
});
