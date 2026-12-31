import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

import { Router } from 'express';

import {
  parseFeedbackMessageRequest,
  parseReportMessageRequest,
} from '@modules/chat/adapters/primary/http/chat.contracts';
import { verifySignedChatImageReadUrl } from '@modules/chat/adapters/primary/http/chat.image-url';
import {
  audioUpload,
  extendTimeoutForAudio,
  parseContext,
  getRequestUser,
  resolveRequestBaseUrl,
  buildImageReadUrl,
  contentTypeByExtension,
} from '@modules/chat/adapters/primary/http/helpers/chat-route.helpers';
import { idempotencyMiddleware } from '@modules/chat/adapters/primary/http/middleware/idempotency.middleware';
import { isS3ImageRef } from '@modules/chat/adapters/secondary/storage/image-storage.s3';
import { resolveLocalImageFilePath } from '@modules/chat/adapters/secondary/storage/image-storage.stub';
import { requireThirdPartyAiConsent } from '@modules/chat/useCase/require-third-party-ai-consent';
import { buildThirdPartyAiConsentChecker } from '@modules/chat/useCase/third-party-ai-consent-checker';
import { badRequest, invalidInput } from '@shared/errors/app.error';
import { requireUser } from '@shared/http/requireUser';
import { isAuthenticatedOrGuest } from '@shared/middleware/authenticated.middleware';
import { dailyChatLimit } from '@shared/middleware/daily-chat-limit.middleware';
import { guestQuestionLimit } from '@shared/middleware/guest-question-limit.middleware';
import { llmCostGuard } from '@shared/middleware/llm-cost-guard.middleware';
import { parseStringParam } from '@shared/middleware/parseStringParam';
import {
  bySession,
  byUserId,
  createRateLimitMiddleware,
} from '@shared/middleware/rate-limit.middleware';
import { refuseCutRequest } from '@shared/middleware/upload-admission.middleware';
import { nonEmpty } from '@shared/utils/defaults';
import { env } from '@src/config/env';

import type { ChatService } from '@modules/chat/useCase/orchestration/chat.service';
import type { ThirdPartyAiConsentChecker } from '@modules/chat/useCase/third-party-ai-consent-checker';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

const MESSAGE_ID_REQUIRED = 'messageId param is required';

function createAudioHandler(chatService: ChatService, consentChecker: ThirdPartyAiConsentChecker) {
  return async (req: Request, res: Response) => {
    const currentUser = getRequestUser(req);
    const parsedAudioContext = parseContext(req.body?.context);
    const context = {
      ...parsedAudioContext,
      locale: nonEmpty(parsedAudioContext?.locale) ?? req.clientLocale,
    };

    if (!req.file) {
      throw invalidInput('audio file is required');
    }

    const sessionId = parseStringParam(req, 'id');
    if (!sessionId) {
      throw invalidInput('session id param is required');
    }

    await requireThirdPartyAiConsent(consentChecker, currentUser?.id, 'audio');
    await requireThirdPartyAiConsent(consentChecker, currentUser?.id, 'text');

    const result = await chatService.postAudioMessage(
      sessionId,
      {
        audio: {
          base64: req.file.buffer.toString('base64'),
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
        },
        context,
      },
      (req as { requestId?: string }).requestId,
      currentUser?.id,
      req.ip,
    );

    res.status(201).json(result);
  };
}

function imageContentType(image: { fileName?: string; contentType?: string }): string {
  const ext = image.fileName?.split('.').pop()?.toLowerCase() ?? '';
  return (
    nonEmpty(image.contentType) ??
    nonEmpty(contentTypeByExtension[ext]) ??
    'application/octet-stream'
  );
}

function createImageServeHandler(chatService: ChatService) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const messageId = parseStringParam(req, 'messageId');
    if (!messageId) {
      throw invalidInput(MESSAGE_ID_REQUIRED);
    }
    const verification = verifySignedChatImageReadUrl({
      messageId,
      token: typeof req.query.token === 'string' ? req.query.token : undefined,
      signature: typeof req.query.sig === 'string' ? req.query.sig : undefined,
    });

    if (!verification.ok) {
      throw badRequest(verification.reason);
    }

    const image = await chatService.getMessageImageRefBySignedToken(messageId);
    if (isS3ImageRef(image.imageRef)) {
      const signed = buildImageReadUrl({
        baseUrl: resolveRequestBaseUrl(req),
        messageId,
        imageRef: image.imageRef,
      });
      if (!signed) {
        throw badRequest('Unable to generate image URL for current storage backend');
      }

      res.redirect(302, signed.url);
      return;
    }

    const imagePath = resolveLocalImageFilePath(image.imageRef, env.storage.localUploadsDir);
    if (!imagePath) {
      res.status(501).json({
        error: {
          code: 'IMAGE_STORAGE_NOT_SUPPORTED',
          message: 'This image backend is not yet supported for direct read URLs.',
        },
      });
      return;
    }

    const fileStat = await stat(imagePath);
    res.setHeader('Content-Type', imageContentType(image));
    res.setHeader('Content-Length', String(fileStat.size));
    res.setHeader('Cache-Control', 'private, max-age=60');

    const stream = createReadStream(imagePath);
    stream.on('error', next);
    stream.pipe(res);
  };
}

function createReportHandler(chatService: ChatService) {
  return async (req: Request, res: Response) => {
    const user = requireUser(req);
    const messageId = parseStringParam(req, 'messageId');
    if (!messageId) {
      throw invalidInput(MESSAGE_ID_REQUIRED);
    }
    const payload = parseReportMessageRequest(req.body ?? {});
    const result = await chatService.reportMessage(
      messageId,
      payload.reason,
      user.id,
      payload.comment,
    );
    res.status(201).json(result);
  };
}

function createFeedbackHandler(chatService: ChatService) {
  return async (req: Request, res: Response) => {
    const user = requireUser(req);
    const messageId = parseStringParam(req, 'messageId');
    if (!messageId) {
      throw invalidInput(MESSAGE_ID_REQUIRED);
    }
    const payload = parseFeedbackMessageRequest(req.body ?? {});
    const result = await chatService.setMessageFeedback(messageId, user.id, payload.value);
    res.status(200).json(result);
  };
}

function createImageUrlHandler(chatService: ChatService) {
  return async (req: Request, res: Response) => {
    const currentUser = getRequestUser(req);
    const messageId = parseStringParam(req, 'messageId');
    if (!messageId) {
      throw invalidInput(MESSAGE_ID_REQUIRED);
    }
    const image = await chatService.getMessageImageRef(messageId, currentUser?.id);
    const signed = buildImageReadUrl({
      baseUrl: resolveRequestBaseUrl(req),
      messageId,
      imageRef: image.imageRef,
    });
    if (!signed) {
      throw badRequest('Unable to generate image URL for current storage backend');
    }
    res.status(200).json(signed);
  };
}

function createTtsHandler(chatService: ChatService, consentChecker: ThirdPartyAiConsentChecker) {
  return async (req: Request, res: Response) => {
    const currentUser = getRequestUser(req);
    const messageId = parseStringParam(req, 'messageId');
    if (!messageId) {
      throw invalidInput(MESSAGE_ID_REQUIRED);
    }

    await requireThirdPartyAiConsent(consentChecker, currentUser?.id, 'audio');

    const result = await chatService.synthesizeSpeech(messageId, currentUser?.id);
    if (!result) {
      res.status(204).end();
      return;
    }
    res.set('Content-Type', result.contentType);
    res.set('Content-Length', String(result.audio.length));
    res.send(result.audio);
  };
}

export const createMediaRouter = (
  chatService: ChatService,
  uploadAdmission?: RequestHandler,
  consentChecker: ThirdPartyAiConsentChecker = buildThirdPartyAiConsentChecker(),
): Router => {
  const router = Router();

  const sessionLimiter = createRateLimitMiddleware({
    limit: env.rateLimit.sessionLimit,
    windowMs: env.rateLimit.windowMs,
    keyGenerator: bySession,
  });

  const userLimiter = createRateLimitMiddleware({
    limit: env.rateLimit.userLimit,
    windowMs: env.rateLimit.windowMs,
    keyGenerator: byUserId,
  });

  router.post(
    '/sessions/:id/audio',
    isAuthenticatedOrGuest,
    dailyChatLimit,
    userLimiter,
    sessionLimiter,
    llmCostGuard,
    idempotencyMiddleware(),
    refuseCutRequest,
    ...(uploadAdmission ? [uploadAdmission] : []),
    extendTimeoutForAudio,
    audioUpload.single('audio'),
    guestQuestionLimit,
    createAudioHandler(chatService, consentChecker),
  );
  router.post(
    '/messages/:messageId/report',
    isAuthenticatedOrGuest,
    userLimiter,
    createReportHandler(chatService),
  );
  router.post(
    '/messages/:messageId/feedback',
    isAuthenticatedOrGuest,
    userLimiter,
    createFeedbackHandler(chatService),
  );
  router.post(
    '/messages/:messageId/image-url',
    isAuthenticatedOrGuest,
    userLimiter,
    createImageUrlHandler(chatService),
  );
  router.post(
    '/messages/:messageId/tts',
    isAuthenticatedOrGuest,
    userLimiter,
    llmCostGuard,
    createTtsHandler(chatService, consentChecker),
  );
  router.get('/messages/:messageId/image', userLimiter, createImageServeHandler(chatService));

  return router;
};
