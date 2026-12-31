import request from 'supertest';

import { authSessionService } from '@modules/auth/useCase';
import { User } from '@modules/auth/domain/user/user.entity';
import { buildChatService } from '@modules/chat';
import { TypeOrmChatRepository } from '@modules/chat/adapters/secondary/persistence/chat.repository.typeorm';
import { ChatService } from '@modules/chat/useCase/orchestration/chat.service';
import { buildThirdPartyAiConsentChecker } from '@modules/chat/useCase/third-party-ai-consent-checker';
import { setMonthlyQuotaRepo } from '@shared/middleware/monthly-session-quota.middleware';
import { PgMonthlyQuotaRepo } from '@shared/middleware/monthly-session-quota.repo.pg';
import { createApp } from '@src/app';
import { InMemoryCacheService } from 'tests/helpers/cache/inMemoryCacheService';
import { installSiteCounter } from 'tests/helpers/chat/site-question.fixtures';
import { resetRateLimits } from 'tests/helpers/http/route-test-setup';
import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';

import type { ChatMediaPurger } from '@modules/chat/jobs/chat-media-purger';
import type { Express } from 'express';

const AI_CHANNELS = ['text', 'image', 'audio', 'profile'] as const;

export interface GuestSession {
  accessToken: string;
  refreshToken: string;
  refreshExpiresIn: number;
  user: { id: number; email: string };
}

export const setClock = (at: string | number): void => {
  jest.useFakeTimers({
    now: new Date(at),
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

export const guideAnswer = (degraded = false) => ({
  text: 'Le peintre a signé sur le mur.',
  metadata: {},
  degraded,
});

export const as = ({ accessToken }: Pick<GuestSession, 'accessToken'>) => ({
  Authorization: `Bearer ${accessToken}`,
});

export class GuestBench {
  app!: Express;
  cache = new InMemoryCacheService();
  counter!: ReturnType<typeof installSiteCounter>;
  repository!: TypeOrmChatRepository;
  readonly photos = new Set<string>();
  readonly generate = jest.fn();
  readonly transcribe = jest.fn();

  readonly mediaPurger: ChatMediaPurger = {
    deleteRefs: async (refs) => {
      for (const ref of refs) this.photos.delete(ref);
      return await Promise.resolve({ deleted: refs, failed: [], skipped: [] });
    },
  };

  private constructor(readonly harness: IntegrationHarness) {}

  static async create(): Promise<GuestBench> {
    const harness = await createIntegrationHarness();
    harness.scheduleStop();
    buildChatService(harness.dataSource);
    return new GuestBench(harness);
  }

  async reset(): Promise<void> {
    await this.harness.reset();
    resetRateLimits();
    this.counter = installSiteCounter();
    setMonthlyQuotaRepo(new PgMonthlyQuotaRepo(this.harness.dataSource));
    this.cache = new InMemoryCacheService();
    this.photos.clear();
    this.generate.mockReset().mockResolvedValue(guideAnswer());
    this.transcribe.mockReset().mockResolvedValue({
      text: 'Qui a peint ce tableau ?',
      model: 'test',
      provider: 'openai',
    });
    this.repository = new TypeOrmChatRepository(this.harness.dataSource);
    this.app = createApp({
      mediaPurger: this.mediaPurger,
      cacheService: this.cache,
      healthCheck: async () => ({ database: 'up' }),
      chatService: new ChatService({
        repository: this.repository,
        cache: this.cache,
        orchestrator: { generate: this.generate },
        audioTranscriber: { transcribe: this.transcribe },
        imageStorage: {
          save: async () => {
            const ref = `local://photo-${String(this.photos.size)}.jpg`;
            this.photos.add(ref);
            return await Promise.resolve(ref);
          },
          deleteByPrefix: async () => {
            await Promise.resolve();
          },
        },
        thirdPartyAiConsentChecker: buildThirdPartyAiConsentChecker(),
      }),
    });
  }

  tryOpen(body: object = { ageConfirmed: true }) {
    return request(this.app).post('/api/auth/guest').send(body);
  }

  async open(channels: readonly string[] = AI_CHANNELS): Promise<GuestSession> {
    const opened = await this.tryOpen();
    expect(opened.status).toBe(201);
    const guest = opened.body as GuestSession;
    for (const channel of channels) await this.grant(guest, `third_party_ai_${channel}_openai`);
    return guest;
  }

  async grant(session: GuestSession, scope: string): Promise<void> {
    const granted = await request(this.app)
      .post('/api/auth/consent')
      .set(as(session))
      .send({ scope, version: '1' });
    expect(granted.status).toBe(201);
  }

  async account(overrides: Partial<User> = {}): Promise<GuestSession> {
    const users = this.harness.dataSource.getRepository(User);
    const user = await users.save(
      users.create({
        email: `compte-${String(await users.count())}@test.musaium.dev`,
        email_verified: true,
        ...overrides,
      }),
    );
    return await authSessionService.socialLogin(await users.findOneByOrFail({ id: user.id }));
  }

  tryConverse(session: GuestSession) {
    return request(this.app).post('/api/chat/sessions').set(as(session)).send({ locale: 'fr' });
  }

  async converse(session: GuestSession): Promise<string> {
    const created = await this.tryConverse(session);
    expect(created.status).toBe(201);
    return (created.body as { session: { id: string } }).session.id;
  }

  ask(
    session: GuestSession,
    conversation: string,
    key: string,
    text = `Parle-moi de ce tableau (${key}).`,
  ) {
    return request(this.app)
      .post(`/api/chat/sessions/${conversation}/messages`)
      .set(as(session))
      .set('Idempotency-Key', key)
      .send({ text });
  }

  photo(session: GuestSession, conversation: string, key: string, image: Buffer) {
    return request(this.app)
      .post(`/api/chat/sessions/${conversation}/messages`)
      .set(as(session))
      .set('Idempotency-Key', key)
      .field('text', 'Que vois-tu ?')
      .attach('image', image, { filename: 'oeuvre.jpg', contentType: 'image/jpeg' });
  }

  speak(session: GuestSession, conversation: string, key: string) {
    return request(this.app)
      .post(`/api/chat/sessions/${conversation}/audio`)
      .set(as(session))
      .set('Idempotency-Key', key)
      .attach('audio', Buffer.from('ID3-question-vocale'), {
        filename: 'question.mp3',
        contentType: 'audio/mpeg',
      });
  }

  send(method: 'get' | 'post' | 'put', path: string) {
    return new request.Test(this.app, method, path);
  }

  async notebook(session: GuestSession): Promise<string[]> {
    const { body } = await request(this.app).get('/api/chat/sessions').set(as(session));
    return (body as { sessions: { id: string }[] }).sessions.map(({ id }) => id);
  }

  count(table: string): Promise<number> {
    return this.harness.dataSource.getRepository(table).count();
  }
}
