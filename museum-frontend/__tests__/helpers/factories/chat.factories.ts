import { faker } from '@faker-js/faker';

import type {
  ChatUiMessage,
  ChatUiMessageMetadata,
  ChatUiEnrichedImage,
  ApiMessage,
} from '@/features/chat/application/chatSessionLogic.pure';
import type { CachedAnswer } from '@/features/chat/application/chatLocalCache';
import type { DashboardSessionCard } from '@/features/chat/domain/dashboard-session';

export const makeChatUiMessage = (overrides?: Partial<ChatUiMessage>): ChatUiMessage => ({
  id: faker.string.uuid(),
  role: 'user',
  text: faker.lorem.sentence(),
  createdAt: faker.date.recent().toISOString(),
  image: null,
  ...overrides,
});

export const makeCachedAnswer = (overrides: Partial<CachedAnswer> = {}): CachedAnswer => ({
  question: 'Who painted the Mona Lisa?',
  answer: 'Leonardo da Vinci painted the Mona Lisa.',
  museumId: 'louvre',
  locale: 'en',
  guideLevel: 'beginner',
  cachedAt: Date.now(),
  source: 'previous-call',
  ...overrides,
});

export const makeApiMessage = (overrides?: Partial<ApiMessage>): ApiMessage => ({
  id: faker.string.uuid(),
  role: 'user',
  text: faker.lorem.sentence(),
  createdAt: faker.date.recent().toISOString(),
  ...overrides,
});

export const makeAssistantMessage = (
  overrides?: Partial<ChatUiMessage>,
  metadataOverrides?: Partial<ChatUiMessageMetadata>,
): ChatUiMessage => {
  const metadata: ChatUiMessageMetadata = {
    detectedArtwork: {
      title: faker.lorem.words(3),
      artist: faker.person.fullName(),
      museum: faker.company.name(),
      room: `Room ${faker.number.int({ min: 1, max: 50 })}`,
      confidence: faker.number.float({ min: 0.5, max: 1, fractionDigits: 2 }),
    },
    recommendations: [faker.lorem.sentence(), faker.lorem.sentence()],
    expertiseSignal: faker.helpers.arrayElement(['beginner', 'intermediate', 'expert']),
    ...metadataOverrides,
  };

  return {
    id: faker.string.uuid(),
    role: 'assistant',
    text: faker.lorem.paragraph(),
    createdAt: faker.date.recent().toISOString(),
    image: null,
    metadata,
    ...overrides,
  };
};

export const makeEnrichedImage = (
  overrides?: Partial<ChatUiEnrichedImage>,
): ChatUiEnrichedImage => ({
  url: 'https://example.com/full.jpg',
  thumbnailUrl: 'https://example.com/thumb.jpg',
  caption: 'A painting',
  rationale: faker.lorem.sentence(),
  source: 'wikidata',
  score: 0.9,
  ...overrides,
});

export const makeDashboardSessionCard = (
  overrides?: Partial<DashboardSessionCard>,
): DashboardSessionCard => ({
  id: faker.string.uuid(),
  title: faker.lorem.words(4),
  subtitle: `${faker.helpers.arrayElement(['Guided mode', 'Standard mode'])} \u2022 ${faker.company.name()}`,
  timeLabel: faker.date.recent().toLocaleString('en-US', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }),
  messageCount: faker.number.int({ min: 0, max: 50 }),
  ...overrides,
});
