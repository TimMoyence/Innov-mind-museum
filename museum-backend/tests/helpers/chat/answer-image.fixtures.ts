import { ImageEnrichmentService } from '@modules/chat/useCase/image/image-enrichment.service';
import { ChatMessageService } from '@modules/chat/useCase/message/chat-message.service';

import { makeSuggestedImage } from './enrichedImage.fixtures';
import { makeMessage, makeSession, makeSessionUser } from './message.fixtures';
import { makeArtOutput } from './orchestratorOutput.fixtures';
import { makeChatRepo } from './repo.fixtures';
import { makeMockKnowledgeBase } from './service-mocks.fixtures';
import { makeUnsplashPhoto } from '../search-clients/unsplash.fixture';

import type { EnrichedImage, SuggestedImage } from '@modules/chat/domain/chat.types';
import type { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import type { OrchestratorOutput } from '@modules/chat/domain/ports/chat-orchestrator.port';
import type {
  ImageSourceClient,
  ImageSourcePhoto,
} from '@modules/chat/domain/ports/image-source.port';
import type { LlmCacheService } from '@modules/chat/useCase/llm/llm-cache.types';
import type { PostMessageResult } from '@modules/chat/useCase/orchestration/chat.service.types';

const SESSION_ID = 'a0a0a0a0-b1b1-4c2c-8d3d-e4e4e4e4e4e4';
const USER_ID = 42;

export const VISITOR_PHOTO = {
  source: 'base64' as const,
  value: 'data:image/jpeg;base64,/9j/4AAQSkZJRgAB',
  mimeType: 'image/jpeg',
};

export const makeImageBank = (
  photos: Partial<ImageSourcePhoto>[] = [],
): jest.Mocked<ImageSourceClient> => ({
  searchPhotos: jest.fn().mockResolvedValue(photos.map((photo) => makeUnsplashPhoto(photo))),
});

export const makeAnswer = (
  subject: string | SuggestedImage | SuggestedImage[] | undefined,
  overrides: Partial<OrchestratorOutput> = {},
): OrchestratorOutput => {
  const entries =
    typeof subject === 'string'
      ? [makeSuggestedImage({ query: subject, caption: subject })]
      : subject;
  return makeArtOutput({
    text: 'Voici ce que je peux vous en dire.',
    metadata: {
      ...(entries ? { suggestedImages: Array.isArray(entries) ? entries : [entries] } : {}),
    },
    ...overrides,
  });
};

interface AnswerImageBenchSetup {
  answers: OrchestratorOutput[];
  history?: ChatMessage[];
  musaium?: ImageSourceClient;
  wikidata?: ImageSourceClient;
  commons?: ImageSourceClient;
  unsplash?: ImageSourceClient;
  llmCache?: LlmCacheService;
  fetchTimeoutMs?: number;
}

export const makeAnswerImageBench = (setup: AnswerImageBenchSetup) => {
  const musaium = setup.musaium ?? makeImageBank();
  const wikidata = setup.wikidata ?? makeImageBank();
  const commons = setup.commons ?? makeImageBank();
  const unsplash = setup.unsplash ?? makeImageBank();
  const session = makeSession({ id: SESSION_ID, locale: 'fr', user: makeSessionUser(USER_ID) });
  const repository = makeChatRepo({
    getSessionById: jest.fn().mockResolvedValue(session),
    persistMessage: jest.fn().mockResolvedValue(makeMessage({ role: 'assistant' })),
    listSessionHistory: jest.fn().mockResolvedValue(setup.history ?? []),
  });
  const generate = jest.fn();
  for (const answer of setup.answers) generate.mockResolvedValueOnce(answer);

  const service = new ChatMessageService({
    repository,
    orchestrator: { generate },
    imageStorage: {
      save: jest.fn().mockResolvedValue('local://photo.jpg'),
      deleteByPrefix: jest.fn().mockResolvedValue(undefined),
      deleteByRef: jest.fn().mockResolvedValue(undefined),
    },
    llmCache: setup.llmCache,
    enrichment: {
      knowledgeBase: makeMockKnowledgeBase(),
      imageEnrichment: new ImageEnrichmentService(
        unsplash,
        {
          cacheTtlMs: 60_000,
          cacheMaxEntries: 100,
          fetchTimeoutMs: setup.fetchTimeoutMs ?? 3_000,
        },
        commons,
        musaium,
        wikidata,
      ),
    },
  });

  const ask = (
    text: string,
    image?: typeof VISITOR_PHOTO,
    museumMode = false,
  ): Promise<PostMessageResult> =>
    service.postMessage(
      SESSION_ID,
      { text, image, context: { locale: 'fr', museumMode } },
      'req-1',
      USER_ID,
    );

  const imagesOf = async (text: string): Promise<EnrichedImage[]> =>
    (await ask(text)).metadata.images ?? [];

  const savedAnswer = (): Record<string, unknown> | undefined =>
    repository.persistMessage.mock.calls
      .map(([message]) => message)
      .find((message) => message.role === 'assistant') as Record<string, unknown> | undefined;

  return { ask, imagesOf, savedAnswer, musaium, wikidata, commons, unsplash };
};
