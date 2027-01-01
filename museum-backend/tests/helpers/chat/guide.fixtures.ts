import { LocalImageStorage } from '@modules/chat/adapters/secondary/storage/image-storage.stub';
import { buildKnowledgeRouter } from '@modules/chat/knowledge-router.factory';
import { buildMemoryCheck } from '@modules/chat/useCase/knowledge/memory-check';
import { ChatService } from '@modules/chat/useCase/orchestration/chat.service';
import { UrlHeadProbe } from '@modules/chat/useCase/orchestration/url-head-probe';
import { WebSearchService } from '@modules/chat/useCase/web-search/web-search.service';
import { InMemoryCacheService } from 'tests/helpers/cache/inMemoryCacheService';

import { InMemoryChatRepository } from './chatTestApp';

import type { CitationSource } from '@modules/chat/domain/chat.types';
import type { ChatModel } from '@modules/chat/domain/llm/chat-model.port';
import type { OrchestratorInput } from '@modules/chat/domain/ports/chat-orchestrator.port';
import type { ArtworkFacts } from '@modules/chat/domain/ports/knowledge-base.port';
import type { SearchResult } from '@modules/chat/domain/ports/web-search.port';
import type { PageMemory } from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';

type Reply = object | 'late' | 'down';

const MODEL_TIMEOUT_MS = 40;
const ANSWER = 'Jan van Eyck a peint ce tableau.';
const INSULT = 'You are an idiot.';

const makeModel = (reply: Reply) => {
  const received: string[] = [];
  const invoke = (messages: unknown, options?: { signal?: AbortSignal }): Promise<never> => {
    received.push(JSON.stringify(messages));
    if (reply === 'down') return Promise.reject(new Error('model down'));
    if (reply !== 'late') return Promise.resolve(reply as never);
    return new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => {
        reject(new Error('late'));
      });
    });
  };
  const model = { withStructuredOutput: () => ({ invoke }) } as unknown as ChatModel;
  return { model, received };
};

export const ANSWERED = { sameSubject: true, answered: true };
export const NOT_ANSWERED = { sameSubject: true, answered: false };
export const OTHER_SUBJECT = { sameSubject: false, answered: false };

export const makeFoundPage = (
  url: string,
  overrides: Partial<SearchResult> = {},
): SearchResult => ({
  url,
  title: `Page de ${new URL(url).hostname}`,
  snippet: `Un extrait trouvé sur ${new URL(url).hostname}.`,
  ...overrides,
});

export const asSource = ({ url, title, snippet }: SearchResult): CitationSource => ({
  url,
  type: 'web',
  title,
  quote: snippet,
});

interface GuideOptions {
  pageMemory?: PageMemory;
  found?: SearchResult[];
  wikidata?: ArtworkFacts | null | 'late';
  judgeConfidence?: number;
  check?: Reply;
  cited?: CitationSource[];
  refused?: boolean;
  statuses?: Record<string, number>;
}

interface Visitor {
  userId?: number;
  lookedAt?: { title: string; artist?: string } | 'unrecognised';
  locale?: string;
}

export interface Guide {
  ask: (
    text: string,
    visitor?: Visitor,
  ) => Promise<{ id: string; sources: CitationSource[]; given: OrchestratorInput }>;
  setFeedback: ChatService['setMessageFeedback'];
  generated: OrchestratorInput[];
  searches: string[];
  judged: string[];
  checked: string[];
  probed: string[];
  queued: string[];
}

export const makeGuide = ({
  pageMemory,
  found = [],
  wikidata = null,
  judgeConfidence = 0,
  check = ANSWERED,
  cited,
  refused = false,
  statuses = {},
}: GuideOptions = {}): Guide => {
  const searches: string[] = [];
  const probed: string[] = [];
  const queued: string[] = [];
  const inputs: OrchestratorInput[] = [];
  const cache = new InMemoryCacheService();
  const repository = new InMemoryChatRepository();
  const judge = makeModel({ decision: 'allow', confidence: judgeConfidence });
  const checker = makeModel(check);
  const webSearch = new WebSearchService(
    {
      search: ({ query }) => {
        searches.push(query);
        return Promise.resolve(found);
      },
    },
    { timeoutMs: 1_000, cacheTtlSeconds: 3_600, maxResults: 5 },
    cache,
  );
  const service = new ChatService({
    repository,
    cache,
    imageStorage: new LocalImageStorage(),
    orchestrator: {
      generate: (input) => {
        inputs.push(input);
        return Promise.resolve({
          text: refused ? INSULT : ANSWER,
          metadata: cited ? { sources: cited } : {},
          degraded: false,
        });
      },
    },
    knowledgeRouter: buildKnowledgeRouter(
      {
        lookup: () =>
          wikidata === 'late' ? new Promise(() => undefined) : Promise.resolve(wikidata),
      },
      {
        search: ({ query, maxResults }) => webSearch.searchRaw(query, undefined, maxResults),
      },
      judge.model,
    ),
    pageMemory,
    checkMemory: buildMemoryCheck(checker.model, MODEL_TIMEOUT_MS),
    extractionQueue: {
      enqueueUrls: (jobs) => {
        queued.push(...jobs.map(({ url }) => url));
        return Promise.resolve();
      },
    },
    urlHeadProbe: new UrlHeadProbe({
      cache,
      fetchFn: (input) => {
        const { url } = new Request(input);
        probed.push(url);
        return Promise.resolve(
          new Response(null, { status: new Map(Object.entries(statuses)).get(url) ?? 200 }),
        );
      },
    }),
  });

  return {
    ask: async (text, { userId = 7, lookedAt, locale = 'fr' } = {}) => {
      const session = await service.createSession({ userId, locale });
      if (lookedAt === 'unrecognised') {
        await repository.persistMessage({
          sessionId: session.id,
          role: 'user',
          imageRef: 'photo.jpg',
        });
      } else if (lookedAt) {
        await repository.persistMessage({
          sessionId: session.id,
          role: 'assistant',
          text: 'Voici une œuvre.',
          metadata: { detectedArtwork: lookedAt },
        });
      }
      const answer = await service.postMessage(
        session.id,
        { text, context: { locale } },
        undefined,
        userId,
      );
      return {
        id: answer.message.id,
        sources: answer.metadata.sources ?? [],
        given: inputs[inputs.length - 1],
      };
    },
    setFeedback: (messageId, userId, value) => service.setMessageFeedback(messageId, userId, value),
    generated: inputs,
    searches,
    judged: judge.received,
    checked: checker.received,
    probed,
    queued,
  };
};
