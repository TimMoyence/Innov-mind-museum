import { DisabledAudioTranscriber } from '@modules/chat/domain/ports/audio-transcriber.port';
import { validateAudioInput } from '@modules/chat/useCase/audio/audio-validation';
import { buildSttPromptBiasFromVisitContext } from '@modules/chat/useCase/audio/stt-prompt-bias';
import { FrictionEscalationService } from '@modules/chat/useCase/guardrail/guardrail-escalation';
import { GuardrailEvaluationService } from '@modules/chat/useCase/guardrail/guardrail-evaluation.service';
import { ImageProcessingService } from '@modules/chat/useCase/image/image-processing.service';
import { withoutGonePages } from '@modules/chat/useCase/knowledge/given-pages';
import { PersonalAnswers } from '@modules/chat/useCase/message/personal-answers';
import { commitAssistantResponse } from '@modules/chat/useCase/orchestration/message-commit';
import { PrepareMessagePipeline } from '@modules/chat/useCase/orchestration/prepare-message.pipeline';
import { ensureSessionAccess } from '@modules/chat/useCase/session/session-access';
import { forgetSessionPages } from '@modules/chat/useCase/session/session-cache';
import { AppError, badRequest, countedRefusal, serviceUnavailable } from '@shared/errors/app.error';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { nonEmpty } from '@shared/utils/defaults';
import { env } from '@src/config/env';

import type { PostAudioMessageInput, PostMessageInput } from '@modules/chat/domain/chat.types';
import type {
  AudioTranscriptionResult,
  AudioTranscriber,
} from '@modules/chat/domain/ports/audio-transcriber.port';
import type {
  ChatOrchestrator,
  OrchestratorInput,
  OrchestratorOutput,
} from '@modules/chat/domain/ports/chat-orchestrator.port';
import type { ImageProcessorPort } from '@modules/chat/domain/ports/image-processor.port';
import type { ImageStorage } from '@modules/chat/domain/ports/image-storage.port';
import type { OcrService } from '@modules/chat/domain/ports/ocr.port';
import type { ChatRepository } from '@modules/chat/domain/session/chat.repository.interface';
import type {
  FrictionScopes,
  FrictionTurnOutcome,
} from '@modules/chat/useCase/guardrail/guardrail-escalation';
import type { LlmJudgeFn } from '@modules/chat/useCase/guardrail/guardrail-evaluation.service';
import type { IGuardrailFrictionStore } from '@modules/chat/useCase/guardrail/guardrail-friction.store';
import type { ImageEnrichmentService } from '@modules/chat/useCase/image/image-enrichment.service';
import type { GivenPage } from '@modules/chat/useCase/knowledge/given-pages';
import type { KnowledgeBaseService } from '@modules/chat/useCase/knowledge/knowledge-base.service';
import type { KnowledgeRouterPort } from '@modules/chat/useCase/knowledge/knowledge-router.service';
import type { MemoryCheck } from '@modules/chat/useCase/knowledge/memory-check';
import type { LlmCacheService } from '@modules/chat/useCase/llm/llm-cache.types';
import type {
  LocationConsentChecker,
  LocationResolver,
} from '@modules/chat/useCase/location-resolver';
import type { UserMemoryService } from '@modules/chat/useCase/memory/user-memory.service';
import type { SharedQuestion } from '@modules/chat/useCase/message/shared-answers';
import type {
  PostMessageResult,
  PostAudioMessageResult,
} from '@modules/chat/useCase/orchestration/chat.service.types';
import type {
  OpenedMessage,
  PrepareReady,
  PrepareRefused,
  PrepareShared,
} from '@modules/chat/useCase/orchestration/prepare-message.pipeline';
import type { UrlHeadProbe } from '@modules/chat/useCase/orchestration/url-head-probe';
import type { ThirdPartyAiConsentChecker } from '@modules/chat/useCase/third-party-ai-consent-checker';
import type { ArtworkKnowledgeRepoPort } from '@modules/knowledge-extraction/domain/ports/artwork-knowledge-repo.port';
import type { ExtractionQueuePort } from '@modules/knowledge-extraction/domain/ports/extraction-queue.port';
import type { PageMemory } from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';
import type { AuditService } from '@shared/audit/audit.service';
import type { CacheService } from '@shared/cache/cache.port';

export const mapOrchestratorError = (err: unknown, requestId?: string): Error => {
  if (err instanceof AppError) return err;
  const candidate = err as { statusCode?: unknown; code?: unknown } | undefined;
  if (
    err instanceof Error &&
    typeof candidate?.statusCode === 'number' &&
    typeof candidate.code === 'string'
  ) {
    return err;
  }
  logger.warn('orchestrator_error_mapped_to_503', {
    requestId,
    error: errorMessage(err),
  });
  return serviceUnavailable('LLM provider unavailable', { code: 'LLM_UNAVAILABLE' });
};

interface Turn {
  input: PostMessageInput;
  scopes: FrictionScopes;
  audit: { sessionId: string; userId?: number; requestId?: string; ip?: string };
}

const shareableQuestion = (
  { sharedQuestion, userMemoryBlock, resolvedLocation }: PrepareReady,
  { degraded }: OrchestratorOutput,
): SharedQuestion | undefined =>
  degraded || userMemoryBlock || resolvedLocation ? undefined : sharedQuestion;

export interface ChatEnrichmentDeps {
  userMemory?: UserMemoryService;
  knowledgeBase?: KnowledgeBaseService;
  knowledgeRouter?: KnowledgeRouterPort;
  imageEnrichment?: ImageEnrichmentService;
  pageMemory?: PageMemory;
  checkMemory?: MemoryCheck;
  extractionQueue?: ExtractionQueuePort;
  locationResolver?: LocationResolver;
  locationConsentChecker?: LocationConsentChecker;
  thirdPartyAiConsentChecker?: ThirdPartyAiConsentChecker;
  artworkKnowledgeRepo?: ArtworkKnowledgeRepoPort;
}

export interface ChatSafetyDeps {
  audit?: AuditService;
  llmJudge?: LlmJudgeFn;
  llmJudgeEnabled?: boolean;
  frictionStore?: IGuardrailFrictionStore;
  frictionSessionThreshold?: number;
  frictionUserThreshold?: number;
}

export interface ChatMessageServiceDeps {
  repository: ChatRepository;
  orchestrator: ChatOrchestrator;
  imageStorage: ImageStorage;
  audioTranscriber?: AudioTranscriber;
  cache?: CacheService;
  ocr?: OcrService;
  enrichment?: ChatEnrichmentDeps;
  safety?: ChatSafetyDeps;
  imageProcessor?: ImageProcessorPort;
  llmCache?: LlmCacheService;
  urlHeadProbe?: UrlHeadProbe;
}

export class ChatMessageService {
  private readonly repository: ChatRepository;
  private readonly orchestrator: ChatOrchestrator;
  private readonly guardrail: GuardrailEvaluationService;
  private readonly pipeline: PrepareMessagePipeline;
  private readonly audioTranscriber: AudioTranscriber;
  private readonly cache?: CacheService;
  private readonly userMemory?: UserMemoryService;
  private readonly personalAnswers: PersonalAnswers;
  private readonly urlHeadProbe?: UrlHeadProbe;
  private readonly imageEnrichment?: ImageEnrichmentService;
  private readonly friction: FrictionEscalationService;

  constructor(deps: ChatMessageServiceDeps) {
    const enrichment = deps.enrichment ?? {};
    const safety = deps.safety ?? {};

    this.repository = deps.repository;
    this.orchestrator = deps.orchestrator;
    this.audioTranscriber = deps.audioTranscriber ?? new DisabledAudioTranscriber();
    this.cache = deps.cache;
    this.personalAnswers = new PersonalAnswers(deps.llmCache, deps.cache);
    this.urlHeadProbe = deps.urlHeadProbe;
    this.userMemory = enrichment.userMemory;
    this.imageEnrichment = enrichment.imageEnrichment;

    const imageProcessor = new ImageProcessingService({
      imageStorage: deps.imageStorage,
      ocr: deps.ocr,
      imageProcessor: deps.imageProcessor,
    });

    this.guardrail = new GuardrailEvaluationService({
      repository: deps.repository,
      audit: safety.audit,
      llmJudge: safety.llmJudge,
      llmJudgeEnabled: safety.llmJudgeEnabled,
    });

    this.friction = new FrictionEscalationService({
      guardrail: this.guardrail,
      frictionStore: safety.frictionStore,
      frictionSessionThreshold:
        safety.frictionSessionThreshold ?? env.guardrails.frictionSessionThreshold,
      frictionUserThreshold: safety.frictionUserThreshold ?? env.guardrails.frictionUserThreshold,
    });

    this.pipeline = new PrepareMessagePipeline({
      repository: deps.repository,
      imageProcessor,
      guardrail: this.guardrail,
      userMemory: enrichment.userMemory,
      knowledgeBase: enrichment.knowledgeBase,
      knowledgeRouter: enrichment.knowledgeRouter,
      pageMemory: enrichment.pageMemory,
      checkMemory: enrichment.checkMemory,
      extractionQueue: enrichment.extractionQueue,
      locationResolver: enrichment.locationResolver,
      locationConsentChecker: enrichment.locationConsentChecker,
      thirdPartyAiConsentChecker: enrichment.thirdPartyAiConsentChecker,
      artworkKnowledgeRepo: enrichment.artworkKnowledgeRepo,
      llmCache: deps.llmCache,
    });
  }

  private async commitResponse(
    sessionId: string,
    prep: OpenedMessage,
    aiResult: OrchestratorOutput,
    options: {
      requestId?: string;
      ip?: string;
      cacheKey?: string | null;
      givenPages: readonly GivenPage[];
      answeredFromMemory: boolean;
      onAdmitted?: () => Promise<void>;
    },
  ): Promise<PostMessageResult> {
    return await commitAssistantResponse(
      {
        guardrail: this.guardrail,
        repository: this.repository,
        userMemory: this.userMemory,
        imageEnrichment: this.imageEnrichment,
      },
      sessionId,
      prep.session,
      aiResult,
      {
        requestedLocale: prep.requestedLocale,
        ownerId: prep.ownerId,
        hasVisitorPhoto: prep.imageRef !== undefined,
        ...options,
      },
    );
  }

  async postMessage(
    sessionId: string,
    input: PostMessageInput,
    requestId?: string,
    currentUserId?: number,
    ip?: string,
  ): Promise<PostMessageResult> {
    try {
      return await this.answer(sessionId, input, requestId, currentUserId, ip);
    } finally {
      await forgetSessionPages(this.cache, sessionId, currentUserId);
    }
  }

  private async answer(
    sessionId: string,
    input: PostMessageInput,
    requestId?: string,
    currentUserId?: number,
    ip?: string,
  ): Promise<PostMessageResult> {
    const prep = await this.pipeline.prepare(sessionId, input, requestId, currentUserId, ip);
    if (prep.kind === 'refused') {
      await this.recordSecurityStrikeOnRefusal(prep, sessionId, requestId, currentUserId, ip);
      return prep.result;
    }

    const userId = prep.ownerId ?? currentUserId;
    const turn: Turn = {
      input,
      scopes: this.friction.scopesFor(sessionId, userId, ip),
      audit: { sessionId, userId, requestId, ip },
    };
    return prep.kind === 'shared'
      ? await this.giveSharedAnswer(prep, turn)
      : await this.giveOwnAnswer(prep, turn);
  }

  private async giveOwnAnswer(prep: PrepareReady, turn: Turn): Promise<PostMessageResult> {
    const { input, audit } = turn;
    const { sessionId, requestId, ip } = audit;
    const orchestratorInput = this.pipeline.buildOrchestratorInput(
      prep,
      input,
      input.text?.trim() ?? '',
      requestId,
    );
    const question = this.personalAnswers.questionOf(prep, orchestratorInput.text ?? '', turn);
    const givenPages = withoutGonePages(prep.knowledge.givenPages, this.urlHeadProbe);
    const { answeredFromMemory, freshUntil } = prep.knowledge;
    const commit = async (
      output: OrchestratorOutput,
      shared?: SharedQuestion,
    ): Promise<PostMessageResult> => {
      const pages = await givenPages;
      return await this.commitResponse(sessionId, prep, output, {
        requestId,
        ip,
        cacheKey: (shared ?? question)?.cacheKey,
        givenPages: pages,
        answeredFromMemory,
        onAdmitted: async () => {
          if (!shared) return;
          const answer = { output, givenPages: pages, answeredFromMemory };
          await this.pipeline.sharedAnswers.keep(shared, answer, freshUntil);
        },
      });
    };

    const cached = question && (await this.personalAnswers.find(question));
    if (cached) return await commit(cached);

    const friction = await this.generate(orchestratorInput, turn);
    if (friction.kind === 'cooldown') return await this.buildCoolDownResult(sessionId, prep);

    const { aiResult, admitted } = friction;
    const given = await commit(aiResult, admitted ? shareableQuestion(prep, aiResult) : undefined);
    if (question) {
      await this.personalAnswers.keep(
        question,
        aiResult,
        async () => (await this.repository.getSessionById(sessionId)) !== null,
      );
    }
    return given;
  }

  private async generate(
    orchestratorInput: OrchestratorInput,
    { scopes, audit }: Turn,
  ): Promise<FrictionTurnOutcome> {
    if (await this.friction.isAnyScopeCoolingDown(scopes)) return { kind: 'cooldown' };
    try {
      return await this.friction.runParallel(
        async () => await this.orchestrator.generate(orchestratorInput),
        orchestratorInput.text ?? '',
        scopes,
        audit,
      );
    } catch (err) {
      throw mapOrchestratorError(err, audit.requestId);
    }
  }

  private async giveSharedAnswer(
    prep: PrepareShared,
    { scopes, audit: { sessionId, requestId, ip } }: Turn,
  ): Promise<PostMessageResult> {
    if (await this.friction.isAnyScopeCoolingDown(scopes)) {
      return await this.buildCoolDownResult(sessionId, prep);
    }
    const { output, givenPages, answeredFromMemory } = prep.answer;
    const given = await this.commitResponse(sessionId, prep, output, {
      requestId,
      ip,
      cacheKey: prep.sharedQuestion.cacheKey,
      givenPages,
      answeredFromMemory,
    });
    return { ...given, shared: true };
  }

  private async recordSecurityStrikeOnRefusal(
    prep: PrepareRefused,
    sessionId: string,
    requestId: string | undefined,
    currentUserId: number | undefined,
    ip: string | undefined,
  ): Promise<void> {
    if (!prep.securityBlock) return;
    const scopes = this.friction.scopesFor(sessionId, currentUserId, ip);
    await this.friction.recordSecurityStrike(scopes, {
      sessionId,
      userId: currentUserId,
      requestId,
      ip,
    });
  }

  private async buildCoolDownResult(
    sessionId: string,
    prep: OpenedMessage,
  ): Promise<PostMessageResult> {
    return await this.guardrail.buildCoolDownRefusal({
      sessionId,
      requestedLocale: prep.requestedLocale,
    });
  }

  async postAudioMessage(
    sessionId: string,
    input: PostAudioMessageInput,
    requestId?: string,
    currentUserId?: number,
    ip?: string,
  ): Promise<PostAudioMessageResult> {
    const session = await ensureSessionAccess(sessionId, this.repository, currentUserId);

    validateAudioInput(input.audio);

    const sttPromptBias = buildSttPromptBiasFromVisitContext(session.visitContext);

    let transcription: AudioTranscriptionResult;
    try {
      transcription = await this.audioTranscriber.transcribe({
        base64: input.audio.base64,
        mimeType: input.audio.mimeType,
        locale: nonEmpty(input.context?.locale) ?? nonEmpty(session.locale),
        requestId,
        prompt: sttPromptBias,
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw badRequest('audio_transcription_failed', {
        requestId,
        cause: errorMessage(err),
      });
    }

    const response = await this.postMessage(
      sessionId,
      {
        text: transcription.text,
        context: input.context,
        dictated: true,
      },
      requestId,
      currentUserId,
      ip,
    ).catch((error: unknown) => {
      throw countedRefusal(error);
    });

    return {
      ...response,
      transcription,
    };
  }
}
