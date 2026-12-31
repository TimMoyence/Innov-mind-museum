import request from 'supertest';

import { UserMemory } from '@modules/chat/domain/memory/userMemory.entity';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { createJpegWithExif } from 'tests/helpers/chat/image-fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const CACHE_KEY = 'llm:v5:generic:none:1:abc';

describeIntegration('APP-6 · effacer sa visite la supprime du serveur [vraie base]', () => {
  let bench: GuestBench;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const erase = (session: GuestSession) =>
    request(bench.app).delete('/api/auth/guest/conversations').set(as(session));

  const visit = async (session: GuestSession): Promise<string> => {
    const conversation = await bench.converse(session);
    const sent = await bench.photo(session, conversation, 'p', await createJpegWithExif());
    expect(sent.status).toBe(201);
    return conversation;
  };

  it('APP-6 · textes, photo, réponse en cache et mémoire supprimés ; l’essai garde ses questions posées', async () => {
    const guest = await bench.open();
    await visit(guest);
    const hidden = await bench.converse(guest);
    expect((await bench.ask(guest, hidden, 'q')).status).toBe(201);
    await request(bench.app).delete(`/api/chat/sessions/${hidden}?archive=true`).set(as(guest));
    const memories = bench.harness.dataSource.getRepository(UserMemory);
    await memories.save(memories.create({ userId: guest.user.id, favoriteArtists: ['Goya'] }));
    const messages = bench.harness.dataSource.getRepository(ChatMessage);
    const answer = await messages.findOneByOrFail({ role: 'assistant' });
    await messages.update(answer.id, { cacheKey: CACHE_KEY });
    await bench.cache.set(CACHE_KEY, 'réponse');
    expect(await bench.notebook(guest)).toHaveLength(1);

    const erased = await erase(guest);

    expect([erased.status, erased.body]).toEqual([200, { conversations: 2 }]);
    for (const table of ['ChatSession', 'ChatMessage', 'UserMemory']) {
      expect([table, await bench.count(table)]).toEqual([table, 0]);
    }
    expect(bench.photos.size).toBe(0);
    expect(bench.cache.has(CACHE_KEY)).toBe(false);
    expect(await bench.notebook(guest)).toEqual([]);

    const next = await bench.converse(guest);
    expect((await bench.ask(guest, next, 'q3')).status).toBe(201);
    expect((await bench.ask(guest, next, 'q4')).status).toBe(403);
  });

  it('APP-6 · rien d’effacé ne rejoint le compte créé ensuite', async () => {
    const guest = await bench.open();
    await visit(guest);
    expect((await erase(guest)).status).toBe(200);
    const account = await bench.account();
    const claimed = await request(bench.app)
      .post('/api/auth/guest/claim')
      .set(as(account))
      .send({ refreshToken: guest.refreshToken });

    expect([claimed.status, claimed.body]).toEqual([200, { conversations: 0 }]);
    expect(await bench.count('ChatMessage')).toBe(0);
  });

  it('APP-6 · photo impossible à effacer → erreur, rien n’est perdu, un nouvel essai aboutit', async () => {
    const guest = await bench.open();
    await visit(guest);
    const deleteRefs = jest
      .spyOn(bench.mediaPurger, 'deleteRefs')
      .mockResolvedValueOnce({ deleted: [], failed: [{ ref: 'x', reason: 'panne' }], skipped: [] });

    expect((await erase(guest)).status).toBe(500);
    expect(await bench.count('ChatMessage')).toBe(2);

    expect((await erase(guest)).status).toBe(200);
    expect(await bench.count('ChatMessage')).toBe(0);
    deleteRefs.mockRestore();
  });

  it('APP-6 · un compte, ou la visite d’un autre, n’est jamais touché', async () => {
    const guest = await bench.open();
    await visit(guest);
    const account = await bench.account();

    const refused = await erase(account);
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ error: { code: 'INVALID_GUEST_SESSION' } });
    expect((await request(bench.app).delete('/api/auth/guest/conversations')).status).toBe(401);

    expect((await erase(await bench.open())).status).toBe(200);
    expect(await bench.count('ChatMessage')).toBe(2);
    expect(bench.photos.size).toBe(1);
  });
});
