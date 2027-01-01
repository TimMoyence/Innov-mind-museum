import { isLocationReceived } from '@modules/chat/useCase/location-resolver';
import { answerSettings } from '@modules/chat/useCase/message/llm-cache-input.helper';
import { resolveLocale } from '@shared/i18n/locale';
import { logger } from '@shared/logger/logger';
import { maskPersonalData } from '@shared/pii/mask-personal-data';
import { utcDayKey } from '@shared/utils/utc-day';

import type { PostMessageInput } from '@modules/chat/domain/chat.types';
import type { OrchestratorOutput } from '@modules/chat/domain/ports/chat-orchestrator.port';
import type { ChatSession } from '@modules/chat/domain/session/chatSession.entity';
import type { GivenPage } from '@modules/chat/useCase/knowledge/given-pages';
import type { LlmCacheKeyInput, LlmCacheService } from '@modules/chat/useCase/llm/llm-cache.types';
import type {
  LocationConsentChecker,
  LocationResolver,
} from '@modules/chat/useCase/location-resolver';
import type { UserMemoryService } from '@modules/chat/useCase/memory/user-memory.service';
import type { OpenedMessage } from '@modules/chat/useCase/orchestration/prepare-message.pipeline';

export interface SharedAnswer {
  output: OrchestratorOutput;
  givenPages: readonly GivenPage[];
  answeredFromMemory: boolean;
}

export interface SharedQuestion {
  input: LlmCacheKeyInput;
  cacheKey: string;
}

export interface SharedAnswersDeps {
  llmCache?: LlmCacheService;
  userMemory?: UserMemoryService;
  locationResolver?: LocationResolver;
  locationConsentChecker?: LocationConsentChecker;
}

const sameWords = (text: string): string =>
  text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

const isInKnownPlace = ({ museumId, museumName, visitContext }: ChatSession): boolean => {
  const isNamedFreely = !museumId && Boolean(museumName ?? visitContext?.museumName);
  return !isNamedFreely && !visitContext?.nearbyMuseums?.length;
};

const isFirstWritten = (
  { history, session }: OpenedMessage,
  { image, dictated }: PostMessageInput,
): boolean => {
  const { artworksDiscussed = [], roomsVisited = [] } = session.visitContext ?? {};
  return (
    !image &&
    !dictated &&
    history.length === 1 &&
    artworksDiscussed.length === 0 &&
    roomsVisited.length === 0
  );
};

export class SharedAnswers {
  constructor(private readonly deps: SharedAnswersDeps) {}

  async questionOf(
    opened: OpenedMessage,
    input: PostMessageInput,
    currentUserId: number | undefined,
  ): Promise<SharedQuestion | null> {
    const { llmCache } = this.deps;
    const text = input.text ?? '';
    if (!llmCache || !isFirstWritten(opened, input) || !isInKnownPlace(opened.session)) return null;
    if (maskPersonalData(text).count > 0) return null;
    if (await this.isPersonal(opened, input, currentUserId)) return null;

    const { session, currentArtwork, requestedLocale } = opened;
    const settings = answerSettings(session, input);
    const { museumAddress, museumDescription } = session.visitContext ?? {};
    const key: LlmCacheKeyInput = {
      ...settings,
      userId: 'anon',
      sharedOn: utcDayKey(),
      locale: resolveLocale([requestedLocale]),
      guideLevel: settings.guideLevel ?? 'beginner',
      prompt: sameWords(text),
      receivedHash: JSON.stringify([museumAddress, museumDescription]),
      currentArtworkKey: session.currentArtworkId
        ? JSON.stringify([session.currentArtworkId, currentArtwork])
        : undefined,
    };
    return { input: key, cacheKey: llmCache.computeKey(key) };
  }

  async find({ input }: SharedQuestion): Promise<SharedAnswer | null> {
    const found = await this.deps.llmCache?.lookup<SharedAnswer>(input);
    return found?.value ?? null;
  }

  async keep({ input }: SharedQuestion, answer: SharedAnswer, freshUntil?: Date): Promise<void> {
    await this.deps.llmCache?.store(input, answer, freshUntil);
  }

  private async isPersonal(
    { ownerId }: OpenedMessage,
    { context }: PostMessageInput,
    currentUserId: number | undefined,
  ): Promise<boolean> {
    const { userMemory, locationResolver, locationConsentChecker } = this.deps;
    try {
      if (userMemory && ownerId && (await userMemory.getMemoryForPrompt(ownerId))) return true;
    } catch {
      logger.warn('shared_answer_memory_unreadable', { userId: ownerId });
      return true;
    }
    return await isLocationReceived(locationResolver, context?.location, {
      userId: ownerId ?? currentUserId,
      consentChecker: locationConsentChecker,
    });
  }
}
