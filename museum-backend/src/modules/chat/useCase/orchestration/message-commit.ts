import { evaluateUserInputGuardrail } from '@modules/chat/useCase/guardrail/art-topic-guardrail';
import { computeSessionUpdates } from '@modules/chat/useCase/session/visit-context';
import { distinctPages } from '@modules/chat/useCase/web-search/distinct-pages';
import { shownPages } from '@modules/chat/useCase/web-search/shown-pages';
import { conflict } from '@shared/errors/app.error';
import { resolveLocale } from '@shared/i18n/locale';
import { sanitizePromptInput } from '@shared/validation/input';

import type { PostMessageResult } from './chat.service.types';
import type {
  ChatAssistantMetadata,
  CitationSource,
  EnrichedImage,
} from '@modules/chat/domain/chat.types';
import type { OrchestratorOutput } from '@modules/chat/domain/ports/chat-orchestrator.port';
import type { ChatRepository } from '@modules/chat/domain/session/chat.repository.interface';
import type { GuardrailEvaluationService } from '@modules/chat/useCase/guardrail/guardrail-evaluation.service';
import type { ImageEnrichmentService } from '@modules/chat/useCase/image/image-enrichment.service';
import type { GivenPage } from '@modules/chat/useCase/knowledge/given-pages';
import type { UserMemoryService } from '@modules/chat/useCase/memory/user-memory.service';
import type { ensureSessionAccess } from '@modules/chat/useCase/session/session-access';

interface CommitDeps {
  guardrail: GuardrailEvaluationService;
  repository: ChatRepository;
  userMemory?: UserMemoryService;
  imageEnrichment?: ImageEnrichmentService;
}

const MAX_SHOWN_PAGES = 5;

const withoutRepeatedPages = (sources: readonly CitationSource[]): CitationSource[] => {
  const webPages = new Set(distinctPages(sources.filter(({ type }) => type === 'web')));
  return sources.filter((source) => source.type !== 'web' || webPages.has(source));
};

const sourcesToShow = (
  cited: readonly CitationSource[],
  given: readonly GivenPage[],
): CitationSource[] => {
  const received = new Map(
    given.map(({ source, facts }) => [
      { ...source, quote: [source.quote, ...facts].join(' · ') },
      source,
    ]),
  );
  const citations = cited.map((citation) => ({
    ...citation,
    url: given.find(({ urls }) => urls.includes(citation.url))?.source.url ?? citation.url,
  }));
  const shown = shownPages(citations, [...received.keys()]).flatMap(
    (page) => received.get(page) ?? [],
  );
  return withoutRepeatedPages(shown).slice(0, MAX_SHOWN_PAGES);
};

const attachSources = (
  metadata: ChatAssistantMetadata,
  {
    allowed,
    givenPages = [],
    answeredFromMemory,
  }: { allowed: boolean; givenPages?: readonly GivenPage[]; answeredFromMemory?: boolean },
): void => {
  const cited = answeredFromMemory ? [] : (metadata.sources ?? []);
  delete metadata.sources;
  delete metadata.answeredFromMemory;
  const sources = allowed ? sourcesToShow(cited, givenPages) : [];
  if (sources.length === 0) return;
  metadata.sources = sources;
  if (answeredFromMemory) metadata.answeredFromMemory = true;
};

async function findAnswerImages(
  outputCheck: Awaited<ReturnType<GuardrailEvaluationService['evaluateOutput']>>,
  imageEnrichment: ImageEnrichmentService | undefined,
): Promise<EnrichedImage[]> {
  const subject = outputCheck.metadata.suggestedImages?.[0];
  if (!outputCheck.allowed || !subject || !imageEnrichment) return [];
  return await imageEnrichment.enrich(subject);
}

function buildCommitPayload(
  session: Awaited<ReturnType<typeof ensureSessionAccess>>,
  outputCheck: Awaited<ReturnType<GuardrailEvaluationService['evaluateOutput']>>,
  aiResult: OrchestratorOutput,
  requestedLocale: string | undefined,
  images: EnrichedImage[],
) {
  const assistantMetadata: ChatAssistantMetadata = { ...outputCheck.metadata };
  delete assistantMetadata.suggestedImages;
  if (images.length > 0) assistantMetadata.images = images;

  const baseSessionUpdates = outputCheck.allowed
    ? computeSessionUpdates(session, assistantMetadata, 'pending')
    : undefined;

  const normalizedLocale = requestedLocale ? resolveLocale([requestedLocale]) : undefined;
  const localeChanged = normalizedLocale && normalizedLocale !== resolveLocale([session.locale]);
  const sessionUpdates = localeChanged
    ? { ...baseSessionUpdates, locale: normalizedLocale }
    : baseSessionUpdates;

  const artworkMatch =
    outputCheck.allowed && aiResult.metadata.detectedArtwork
      ? {
          artworkId: aiResult.metadata.detectedArtwork.artworkId,
          title: aiResult.metadata.detectedArtwork.title,
          artist: aiResult.metadata.detectedArtwork.artist,
          confidence: aiResult.metadata.detectedArtwork.confidence,
          source: aiResult.metadata.detectedArtwork.source,
          room: aiResult.metadata.detectedArtwork.room,
        }
      : undefined;

  return { assistantText: outputCheck.text, assistantMetadata, sessionUpdates, artworkMatch };
}

function rememberVisit(
  deps: { userMemory?: UserMemoryService },
  sessionId: string,
  ownerId: number | undefined,
  sessionUpdates: ReturnType<typeof computeSessionUpdates> | undefined,
  locale?: string | null,
): void {
  if (deps.userMemory && ownerId && sessionUpdates?.visitContext) {
    deps.userMemory
      .updateAfterSession(ownerId, sessionUpdates.visitContext, sessionId, locale ?? 'en')
      .catch(() => undefined);
  }
}

function namePendingArtwork(
  sessionUpdates: ReturnType<typeof computeSessionUpdates> | undefined,
  messageId: string,
): void {
  const discussed = sessionUpdates?.visitContext?.artworksDiscussed ?? [];
  const pendingArtwork = discussed.find((artwork) => artwork.messageId === 'pending');
  if (pendingArtwork) pendingArtwork.messageId = messageId;
}

async function persistAssistantMessage(
  repository: ChatRepository,
  sessionId: string,
  payload: {
    assistantText: string;
    assistantMetadata: ReturnType<typeof buildCommitPayload>['assistantMetadata'];
    sessionUpdates: ReturnType<typeof buildCommitPayload>['sessionUpdates'];
    artworkMatch: ReturnType<typeof buildCommitPayload>['artworkMatch'];
    cacheKey?: string | null;
  },
): Promise<Awaited<ReturnType<ChatRepository['persistMessage']>>> {
  try {
    return await repository.persistMessage({
      sessionId,
      role: 'assistant',
      text: payload.assistantText,
      metadata: payload.assistantMetadata as Record<string, unknown>,
      sessionUpdates: payload.sessionUpdates,
      artworkMatch: payload.artworkMatch,
      cacheKey: payload.cacheKey ?? null,
    });
  } catch (error) {
    if ((error as Error).name === 'OptimisticLockVersionMismatchError') {
      throw conflict('Session was modified concurrently');
    }
    throw error;
  }
}

const cleanSuggestions = (suggestions: string[] = []): string[] =>
  suggestions
    .map((s) => sanitizePromptInput(s, 60))
    .filter((text) => text && evaluateUserInputGuardrail({ text }).allow);

export async function commitAssistantResponse(
  deps: CommitDeps,
  sessionId: string,
  session: Awaited<ReturnType<typeof ensureSessionAccess>>,
  aiResult: OrchestratorOutput,
  options: {
    requestedLocale: string | undefined;
    ownerId: number | undefined;
    hasVisitorPhoto?: boolean;
    requestId?: string;
    ip?: string;
    givenPages?: readonly GivenPage[];
    answeredFromMemory?: boolean;
    cacheKey?: string | null;
    onAdmitted?: () => Promise<void>;
  },
): Promise<PostMessageResult> {
  const { requestedLocale, ownerId, hasVisitorPhoto, requestId, ip, cacheKey } = options;
  const outputCheck = await deps.guardrail.evaluateOutput({
    text: aiResult.text,
    metadata: aiResult.metadata,
    suggestions: aiResult.suggestions,
    requestedLocale,
    context: {
      sessionId,
      userId: ownerId,
      requestId,
      ip,
      locale: requestedLocale,
    },
  });

  const { assistantText, assistantMetadata, sessionUpdates, artworkMatch } = buildCommitPayload(
    session,
    outputCheck,
    aiResult,
    requestedLocale,
    hasVisitorPhoto ? [] : await findAnswerImages(outputCheck, deps.imageEnrichment),
  );

  attachSources(assistantMetadata, { ...options, allowed: outputCheck.allowed });

  const assistantMessage = await persistAssistantMessage(deps.repository, sessionId, {
    assistantText,
    assistantMetadata,
    sessionUpdates,
    artworkMatch,
    cacheKey: cacheKey ?? null,
  });

  if (outputCheck.allowed) namePendingArtwork(sessionUpdates, assistantMessage.id);
  rememberVisit(deps, sessionId, ownerId, sessionUpdates, session.locale);
  if (outputCheck.allowed) await options.onAdmitted?.();

  const suggestions = outputCheck.allowed ? cleanSuggestions(aiResult.suggestions) : [];

  assistantMetadata.phase = 'done';

  return {
    sessionId,
    message: {
      id: assistantMessage.id,
      role: 'assistant',
      text: assistantText,
      createdAt: assistantMessage.createdAt.toISOString(),
      ...(suggestions.length > 0 ? { suggestions } : {}),
    },
    metadata: assistantMetadata,
    ...(aiResult.degraded && { degraded: true }),
  };
}
