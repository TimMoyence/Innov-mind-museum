import { trustTokenClaims } from 'tests/helpers/auth/session-reader';
import request from 'supertest';

import { InMemoryCacheService } from 'tests/helpers/cache/inMemoryCacheService';
import { makeToken } from 'tests/helpers/auth/token.helpers';
import { makeUser } from 'tests/helpers/auth/user.fixtures';
import { buildChatTestService } from 'tests/helpers/chat/chatTestApp';
import { resetRateLimits, stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';
import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';

import { User } from '@modules/auth/domain/user/user.entity';
import { UserRepositoryPg } from '@modules/auth/adapters/secondary/pg/user.repository.pg';
import { TypeOrmChatRepository } from '@modules/chat/adapters/secondary/persistence/chat.repository.typeorm';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { ChatSession } from '@modules/chat/domain/session/chatSession.entity';
import { createApp } from '@src/app';
import { Repository } from 'typeorm';

import type { ChatService } from '@modules/chat/useCase/orchestration/chat.service';
import type { Express } from 'express';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

describeIntegration('APP-CARNET-6 · seul le propriétaire supprime sa conversation', () => {
  let harness: IntegrationHarness;
  let repository: TypeOrmChatRepository;
  let app: Express;
  let chatService: ChatService;
  let owner: number;
  let stranger: number;

  beforeAll(async () => {
    harness = await createIntegrationHarness();
    harness.scheduleStop();
    repository = new TypeOrmChatRepository(harness.dataSource);
  });

  beforeEach(async () => {
    await harness.reset();
    resetRateLimits();
    chatService = buildChatTestService({ repository, cache: new InMemoryCacheService() });
    app = createApp({
      sessionReader: trustTokenClaims,
      chatService,
      healthCheck: async () => ({ database: 'up' }),
    });
    const users = harness.dataSource.getRepository(User);
    const register = async (id: number) =>
      (await users.save(makeUser({ id, email: `visitor-${String(id)}@test.musaium.dev` }))).id;
    owner = await register(1);
    stranger = await register(2);
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const as = (userId: number) => ({
    Authorization: `Bearer ${makeToken({ sub: String(userId) })}`,
  });
  const converse = async (messageCount: number) => {
    const { id } = await repository.createSession({ userId: owner });
    for (let turn = 0; turn < messageCount; turn += 1) {
      await repository.persistMessage({ sessionId: id, role: 'user', text: `mot ${String(turn)}` });
    }
    return id;
  };
  const remove = (id: string, userId = owner) =>
    request(app).delete(`/api/chat/sessions/${id}?archive=true`).set(as(userId));
  const listed = async () => {
    const { body } = await request(app).get('/api/chat/sessions').set(as(owner));
    return (body as { sessions: { id: string }[] }).sessions.map(({ id }) => id);
  };
  const sessionsKept = () => harness.dataSource.getRepository(ChatSession).count();
  const messagesKept = () => harness.dataSource.getRepository(ChatMessage).count();

  it('hides a conversation from its owner everywhere, and keeps its messages in the database', async () => {
    const id = await converse(4);
    const other = await converse(1);
    expect(await listed()).toEqual(expect.arrayContaining([id, other]));

    const response = await remove(id);

    expect(response.body).toEqual({ sessionId: id, deleted: true });
    expect(await listed()).toEqual([other]);
    expect(await sessionsKept()).toBe(2);
    expect(await messagesKept()).toBe(5);
  });

  it('answers that an archived conversation does not exist, to read, write or remove it', async () => {
    const id = await converse(2);
    await request(app).get(`/api/chat/sessions/${id}`).set(as(owner)).expect(200);
    const [message] = await repository.listSessionHistory(id, 1);
    await remove(id);

    await request(app).get(`/api/chat/sessions/${id}`).set(as(owner)).expect(404);
    await request(app)
      .post(`/api/chat/sessions/${id}/messages`)
      .set(as(owner))
      .send({ text: 'Encore là ?' })
      .expect(404);
    await request(app)
      .post(`/api/chat/messages/${message?.id ?? ''}/report`)
      .set(as(owner))
      .send({ reason: 'other' })
      .expect(404);
    await remove(id).expect(404);
    expect(await messagesKept()).toBe(2);
  });

  it('erases an empty conversation', async () => {
    const id = await converse(0);
    await remove(id).expect(200);

    expect(await sessionsKept()).toBe(0);
  });

  it('refuses another account, and a visitor who is not signed in', async () => {
    const id = await converse(1);

    await remove(id, stranger).expect(404);
    await request(app).delete(`/api/chat/sessions/${id}?archive=true`).expect(401);
    expect(await listed()).toEqual([id]);
  });

  it('never archives a conversation that an app only leaves', async () => {
    const id = await converse(1);
    const response = await request(app).delete(`/api/chat/sessions/${id}`).set(as(owner));

    expect(response.body).toEqual({ sessionId: id, deleted: false });
    expect(await listed()).toEqual([id]);
  });

  it.each(['TRUE', '1', 'false', 'true&archive=true'])(
    'never archives when asked with archive=%s',
    async (value) => {
      const id = await converse(1);
      const response = await request(app)
        .delete(`/api/chat/sessions/${id}?archive=${value}`)
        .set(as(owner));

      expect(response.body).toEqual({ sessionId: id, deleted: false });
      expect(await listed()).toEqual([id]);
    },
  );

  it('stops serving the photo of an archived conversation', async () => {
    const id = await converse(0);
    const photo = await repository.persistMessage({
      sessionId: id,
      role: 'user',
      imageRef: 'local://photo.jpg',
    });
    await expect(chatService.getMessageImageRefBySignedToken(photo.id)).resolves.toMatchObject({
      imageRef: 'local://photo.jpg',
    });
    await remove(id).expect(200);

    await expect(chatService.getMessageImageRefBySignedToken(photo.id)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('stays archived when an answer is being saved at the same moment', async () => {
    const id = await converse(1);
    let archiving: Promise<void> | undefined;
    const save = Repository.prototype.save;
    const spy = jest.spyOn(Repository.prototype, 'save').mockImplementation(async function (
      this: Repository<object>,
      entity: object,
    ) {
      if (entity instanceof ChatSession && !archiving) {
        archiving = repository.archiveSession(id);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return await save.call(this, entity);
    });
    await repository.persistMessage({ sessionId: id, role: 'assistant', text: 'Voici.' });
    await archiving;
    spy.mockRestore();

    expect(archiving).toBeDefined();
    expect(await listed()).toEqual([]);
  });

  it('keeps both messages saved at the same moment', async () => {
    const id = await converse(0);
    const save = Repository.prototype.save;
    const spy = jest.spyOn(Repository.prototype, 'save').mockImplementation(async function (
      this: Repository<object>,
      entity: object,
    ) {
      const saved = await save.call(this, entity);
      if (entity instanceof ChatMessage) await new Promise((resolve) => setTimeout(resolve, 100));
      return saved;
    });
    const saved = await Promise.allSettled(
      ['Un', 'Deux'].map((text) =>
        repository.persistMessage({ sessionId: id, role: 'user', text }),
      ),
    );
    spy.mockRestore();

    expect(saved.map(({ status }) => status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await messagesKept()).toBe(2);
  });

  it('keeps the date of the last exchange, which rules how long the messages are kept', async () => {
    const id = await converse(1);
    const readDate = async () => (await repository.getSessionById(id))?.updatedAt;
    const before = await readDate();
    await remove(id).expect(200);

    expect(await readDate()).toEqual(before);
  });

  it('exports archived conversations, and erases them with the account', async () => {
    const id = await converse(1);
    await remove(id).expect(200);

    const { sessions } = await repository.exportUserData(owner);
    expect(sessions.map((session) => session.id)).toEqual([id]);

    await new UserRepositoryPg(harness.dataSource).deleteUser(owner);
    expect(await sessionsKept()).toBe(0);
    expect(await messagesKept()).toBe(0);
  });
});
