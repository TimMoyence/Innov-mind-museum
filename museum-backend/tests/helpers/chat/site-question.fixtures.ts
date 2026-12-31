import express, { type Express } from 'express';
import request from 'supertest';

import { createSiteQuestionRouter } from '@modules/chat/adapters/primary/http/routes/site-question.route';
import { buildSiteQuestionService } from '@modules/chat/site-question.factory';
import { WebSearchService } from '@modules/chat/useCase/web-search/web-search.service';
import { MemoryCacheService } from '@shared/cache/memory-cache.service';
import { errorHandler } from '@shared/middleware/error.middleware';
import { setRedisRateLimitStore } from '@shared/middleware/rate-limit.middleware';
import { RedisRateLimitStore } from '@shared/middleware/redis-rate-limit-store';

import { makeMockCache } from './cacheService.fixtures';

import type { ChatModel } from '@modules/chat/domain/llm/chat-model.port';
import type {
  ArtworkFacts,
  KnowledgeBaseProvider,
} from '@modules/chat/domain/ports/knowledge-base.port';
import type { SearchResult, WebSearchProvider } from '@modules/chat/domain/ports/web-search.port';
import type { ChatRepository } from '@modules/chat/domain/session/chat.repository.interface';
import type { MainAssistantOutput } from '@modules/chat/useCase/llm/llm-sections';
import type Redis from 'ioredis';

export const installSiteCounter = () => {
  const counts = new Map<string, number>();
  const state = { down: false };
  const redis = {
    eval: (script: string, _keys: number, key: string, windowMs: string) => {
      if (state.down) return Promise.reject(new Error('redis down'));
      if (script.includes("'DECR'")) {
        const left = Math.max((counts.get(key) ?? 0) - 1, 0);
        counts.set(key, left);
        return Promise.resolve(left);
      }
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return Promise.resolve([count, Number(windowMs), Date.now() + Number(windowMs)]);
    },
  };
  setRedisRateLimitStore(new RedisRateLimitStore(redis as unknown as Redis));
  return { counts, state };
};

const messagesText = (messages: unknown): string =>
  (messages as { content: unknown }[]).map((message) => String(message.content)).join('\n');

export interface SiteBenchOptions {
  answer?: Partial<MainAssistantOutput>;
  failures?: number;
  verdict?: string;
  facts?: ArtworkFacts;
  web?: SearchResult[];
}

export const makeSiteBench = (options: SiteBenchOptions = {}) => {
  const answers: string[] = [];
  const judged: string[] = [];
  let failures = options.failures ?? 0;
  const model: ChatModel = {
    invoke: () => Promise.reject(new Error('invoke direct')),
    stream: () => Promise.reject(new Error('stream direct')),
    withStructuredOutput: <T>(_schema: unknown, config?: { name?: string }) => ({
      invoke: (messages: unknown): Promise<T> => {
        if (config?.name === 'JudgeDecision') {
          judged.push(messagesText(messages));
          return Promise.resolve({
            decision: options.verdict ?? 'allow',
            confidence: 0.95,
          } as T);
        }
        answers.push(messagesText(messages));
        if (failures > 0) {
          failures -= 1;
          return Promise.reject(new Error('modèle en panne'));
        }
        return Promise.resolve({
          text: 'Rembrandt a peint cette toile en 1642.',
          deeperContext: null,
          imageDescription: null,
          suggestedImages: null,
          detectedArtwork: null,
          recommendations: null,
          expertiseSignal: null,
          citations: null,
          sources: null,
          ...options.answer,
        } as T);
      },
    }),
  };
  const repositoryCalls: string[] = [];
  const repository = new Proxy({} as ChatRepository, {
    get: (_target, method) => () => {
      repositoryCalls.push(String(method));
      return Promise.resolve(null);
    },
  });
  const lookup = jest.fn<Promise<ArtworkFacts | null>, Parameters<KnowledgeBaseProvider['lookup']>>(
    () => Promise.resolve(options.facts ?? null),
  );
  const search = jest.fn<Promise<SearchResult[]>, Parameters<WebSearchProvider['search']>>(() =>
    Promise.resolve(options.web ?? []),
  );
  const cache = makeMockCache();
  const service = buildSiteQuestionService({
    repository,
    model,
    judgeModel: model,
    knowledgeBase: { lookup },
    webSearch: new WebSearchService(
      { search },
      { timeoutMs: 1_000, cacheTtlSeconds: 3_600, maxResults: 5 },
      new MemoryCacheService(),
    ),
    cache,
  });
  return { service, answers, judged, repositoryCalls, lookup, search, cache };
};

export const makeSiteApp = (
  service: ReturnType<typeof makeSiteBench>['service'],
  user?: { id: number; role: string },
): Express => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use((req, _res, next) => {
    if (user) Object.assign(req, { user });
    next();
  });
  app.use(
    '/api/site',
    createSiteQuestionRouter(() => service),
  );
  app.use(errorHandler);
  return app;
};

export const makeSiteQuestion = (overrides: Record<string, unknown> = {}) => ({
  artwork: 'night-watch',
  question: 'Qui l’a peint ?',
  locale: 'fr',
  consent: true,
  ...overrides,
});

export const askSite = async (
  app: Express,
  body: object = makeSiteQuestion(),
  ip = '203.0.113.7',
): Promise<request.Response> =>
  await request(app).post('/api/site/questions').set('X-Forwarded-For', ip).send(body);
