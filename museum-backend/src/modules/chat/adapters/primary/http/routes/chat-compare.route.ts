import { Router } from 'express';

import {
  getRequestUser,
  upload,
} from '@modules/chat/adapters/primary/http/helpers/chat-route.helpers';
import { idempotencyMiddleware } from '@modules/chat/adapters/primary/http/middleware/idempotency.middleware';
import { compareRequestSchema } from '@modules/chat/adapters/primary/http/schemas/compare.schemas';
import { requireThirdPartyAiConsent } from '@modules/chat/useCase/require-third-party-ai-consent';
import { buildThirdPartyAiConsentChecker } from '@modules/chat/useCase/third-party-ai-consent-checker';
import {
  AppError,
  compareGuardrailBlocked,
  compareInvalidImage,
  compareInvalidTopK,
  invalidInput,
} from '@shared/errors/app.error';
import { extractLangCode } from '@shared/i18n/locale';
import { isAuthenticatedOrGuest } from '@shared/middleware/authenticated.middleware';
import { dailyChatLimit } from '@shared/middleware/daily-chat-limit.middleware';
import { guestQuestionLimit } from '@shared/middleware/guest-question-limit.middleware';
import { byUserId, createRateLimitMiddleware } from '@shared/middleware/rate-limit.middleware';
import { refuseCutRequest } from '@shared/middleware/upload-admission.middleware';
import { formatZodIssues } from '@shared/validation/zod-issue.formatter';
import { env } from '@src/config/env';

import type { CompareResult } from '@modules/chat/domain/visual-similarity/compare-result.types';
import type { ThirdPartyAiConsentChecker } from '@modules/chat/useCase/third-party-ai-consent-checker';
import type { Request, Response, RequestHandler } from 'express';
import type { z } from 'zod';

interface CompareUseCaseInput {
  sessionId: string;
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  topK: number;
  locale: 'fr' | 'en';
  museumQids?: string[];
  museumId?: number | null;
  ownerId?: number;
}

export interface CompareRouterDeps {
  compareImageUseCase: (input: CompareUseCaseInput) => Promise<CompareResult>;
  uploadAdmission?: RequestHandler;
  verifySessionAccess: (
    sessionId: string,
    ownerId: number | undefined,
  ) => Promise<{ museumId: number | null }>;
  consentChecker?: ThirdPartyAiConsentChecker;
}

const DEFAULT_LOCALE: 'fr' | 'en' = 'en';

function resolveLocale(bodyLocale: 'fr' | 'en' | undefined, req: Request): 'fr' | 'en' {
  for (const candidate of [bodyLocale, req.clientLocale]) {
    if (!candidate) continue;
    const code = extractLangCode(candidate);
    if (code === 'fr' || code === 'en') return code;
  }
  return DEFAULT_LOCALE;
}

function resolveExistingMuseumQids(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value === undefined) return [];
  return [value];
}

function normaliseMuseumQids(body: Record<string, unknown>): Record<string, unknown> {
  const { 'museumQids[]': bracketField, ...rest } = body;
  if (bracketField === undefined) return body;

  const list = Array.isArray(bracketField) ? bracketField : [bracketField];
  const existing = resolveExistingMuseumQids(rest.museumQids);
  return { ...rest, museumQids: [...existing, ...list] };
}

function isTopKOnlyZodFailure(issues: readonly z.core.$ZodIssue[]): boolean {
  if (issues.length === 0) return false;
  return issues.every((issue) => issue.path[0] === 'topK');
}

function mapUseCaseError(error: unknown): unknown {
  if (!(error instanceof AppError)) return error;
  if (error.statusCode !== 400 || error.code !== 'BAD_REQUEST') return error;

  if (error.message === 'Image contains disallowed content') {
    return compareGuardrailBlocked(error.message, error.details);
  }
  return compareInvalidImage(error.message, error.details, error.inputRejected);
}

function parseCompareBody(body: unknown): z.output<typeof compareRequestSchema> {
  const parsed = compareRequestSchema.safeParse(
    normaliseMuseumQids((body ?? {}) as Record<string, unknown>),
  );
  if (parsed.success) return parsed.data;

  const { issues } = parsed.error;
  const formatted = formatZodIssues(issues);
  throw isTopKOnlyZodFailure(issues)
    ? compareInvalidTopK(formatted, issues)
    : invalidInput(formatted);
}

function createCompareHandler(deps: CompareRouterDeps, consentChecker: ThirdPartyAiConsentChecker) {
  return async (req: Request, res: Response): Promise<void> => {
    await requireThirdPartyAiConsent(consentChecker, getRequestUser(req)?.id, 'image');

    if (!req.file) {
      throw compareInvalidImage('image file is required', undefined, true);
    }

    const body = parseCompareBody(req.body);
    const locale = resolveLocale(body.locale, req);
    const ownerId = req.user?.id;

    const { museumId: sessionMuseumId } = await deps.verifySessionAccess(body.sessionId, ownerId);

    const mimeType = req.file.mimetype as CompareUseCaseInput['mimeType'];

    const useCaseInput: CompareUseCaseInput = {
      sessionId: body.sessionId,
      buffer: req.file.buffer,
      mimeType,
      topK: body.topK,
      locale,
      ...(body.museumQids !== undefined ? { museumQids: body.museumQids } : {}),
      ...(sessionMuseumId !== null ? { museumId: sessionMuseumId } : {}),
      ...(ownerId !== undefined ? { ownerId } : {}),
    };

    let result: CompareResult;
    try {
      result = await deps.compareImageUseCase(useCaseInput);
    } catch (error) {
      throw mapUseCaseError(error);
    }

    if (result.fallbackReason === 'encoder_unavailable') {
      throw new AppError({
        message: 'Visual similarity encoder is temporarily unavailable',
        statusCode: 503,
        code: 'COMPARE_ENCODER_UNAVAILABLE',
        details: result,
      });
    }

    res.status(200).json(result);
  };
}

export const createCompareRouter = (deps: CompareRouterDeps): Router => {
  const router = Router();

  const consentChecker = deps.consentChecker ?? buildThirdPartyAiConsentChecker();

  const userLimiter = createRateLimitMiddleware({
    limit: env.rateLimit.userLimit,
    windowMs: env.rateLimit.windowMs,
    keyGenerator: byUserId,
  });

  router.post(
    '/compare',
    isAuthenticatedOrGuest,
    dailyChatLimit,
    userLimiter,
    idempotencyMiddleware(),
    refuseCutRequest,
    ...(deps.uploadAdmission ? [deps.uploadAdmission] : []),
    upload.single('image'),
    guestQuestionLimit,
    createCompareHandler(deps, consentChecker),
  );

  return router;
};
