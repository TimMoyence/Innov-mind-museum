import { evaluateUserInputGuardrail } from '@modules/chat/useCase/guardrail/art-topic-guardrail';
import { computeSessionUpdates } from '@modules/chat/useCase/session/visit-context';
import { distinctPages } from '@modules/chat/useCase/web-search/distinct-pages';
import { shownPages, withoutWikidata } from '@modules/chat/useCase/web-search/shown-pages';
import { conflict } from '@shared/errors/app.error';
import { resolveLocale } from '@shared/i18n/locale';
import { sanitizePromptInput } from '@shared/validation/input';

import type { PostMessageResult } from './chat.service.types';
import type { UrlHeadProbe } from './url-head-probe';
import type {
  ChatAssistantMetadata,
  CitationSource,
  EnrichedImage,
} from '@modules/chat/domain/chat.types';
import type { OrchestratorOutput } from '@modules/chat/domain/ports/chat-orchestrator.port';
import type { ChatRepository } from '@modules/chat/domain/session/chat.repository.interface';
import type { GuardrailEvaluationService } from '@modules/chat/useCase/guardrail/guardrail-evaluation.service';
import type { ImageEnrichmentService } from '@modules/chat/useCase/image/image-enrichment.service';
import type { UserMemoryService } from '@modules/chat/useCase/memory/user-memory.service';
import type { ensureSessionAccess } from '@modules/chat/useCase/session/session-access';

interface CommitDeps {
  guardrail: GuardrailEvaluationService;
  repository: ChatRepository;
  userMemory?: UserMemoryService;
  urlHeadProbe?: UrlHeadProbe;
  imageEnrichment?: ImageEnrichmentService;
}

async function reachableSources(
  sources: CitationSource[],
  urlHeadProbe: UrlHeadProbe | undefined,
): Promise<CitationSource[]> {
  if (!urlHeadProbe) return sources;
  const probeMap = await urlHeadProbe.probeBatch(sources.map((s) => s.url));
  return sources.filter((s) => probeMap.get(s.url)?.reachable === true);
}

function withoutRepeatedPages(sources: CitationSource[]): CitationSource[] {
  const webPages = new Set(distinctPages(sources.filter(({ type }) => type === 'web')));
  return sources.filter((source) => source.type !== 'web' || webPages.has(source));
}

async function applyAntiHallucinationFilters(
  metadata: ReturnType<typeof buildCommitPayload>['assistantMetadata'],
  grounding: {
    allowed: boolean;
    routerFacts?: readonly string[];
    routerSources?: readonly CitationSource[];
  },
  urlHeadProbe: UrlHeadProbe | undefined,
): Promise<void> {
  const { allowed, routerFacts = [], routerSources = [] } = grounding;
  const cited = metadata.sources ?? [];
  delete metadata.sources;
  if (!allowed) return;

  const pages = routerFacts.length > 0 ? shownPages(cited, routerSources) : withoutWikidata(cited);
  if (pages.length === 0) return;

  const reachable = await reachableSources(pages, urlHeadProbe);
  if (reachable.length > 0) metadata.sources = withoutRepeatedPages(reachable);
}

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
    routerFacts?: readonly string[];
    routerSources?: readonly CitationSource[];
    cacheKey?: string | null;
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

  const grounding = { ...options, allowed: outputCheck.allowed };
  await applyAntiHallucinationFilters(assistantMetadata, grounding, deps.urlHeadProbe);

  const assistantMessage = await persistAssistantMessage(deps.repository, sessionId, {
    assistantText,
    assistantMetadata,
    sessionUpdates,
    artworkMatch,
    cacheKey: cacheKey ?? null,
  });

  if (outputCheck.allowed && sessionUpdates?.visitContext) {
    const pendingArtwork = sessionUpdates.visitContext.artworksDiscussed.find(
      (a) => a.messageId === 'pending',
    );
    if (pendingArtwork) {
      pendingArtwork.messageId = assistantMessage.id;
    }
  }

  rememberVisit(deps, sessionId, ownerId, sessionUpdates, session.locale);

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
