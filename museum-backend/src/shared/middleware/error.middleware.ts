import { MulterError } from 'multer';
import { QueryFailedError } from 'typeorm';

import { AppError } from '@shared/errors/app.error';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { markInputRejected } from '@shared/middleware/input-rejected';
import { captureExceptionWithContext } from '@shared/observability/sentry';

import type { ErrorRequestHandler, Response, Request } from 'express';

interface ErrorResponseShape {
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}

const isAppErrorLike = (error: unknown): error is AppError => {
  if (error instanceof AppError) return true;
  if (!(error instanceof Error)) return false;
  const candidate = error as Error & { statusCode?: unknown; code?: unknown };
  return typeof candidate.statusCode === 'number' && typeof candidate.code === 'string';
};

const MULTER_PAYLOAD_TOO_LARGE_CODES = new Set<MulterError['code']>([
  'LIMIT_FILE_SIZE',
  'LIMIT_PART_COUNT',
  'LIMIT_FIELD_COUNT',
  'LIMIT_FIELD_KEY',
  'LIMIT_FIELD_VALUE',
]);

const MULTER_413_MESSAGES: Partial<Record<MulterError['code'], string>> = {
  LIMIT_FILE_SIZE: 'File too large',
  LIMIT_PART_COUNT: 'Too many parts',
  LIMIT_FIELD_COUNT: 'Too many fields',
  LIMIT_FIELD_KEY: 'Field name too long',
  LIMIT_FIELD_VALUE: 'Field value too long',
};

const isBodyReadError = (error: unknown): error is Error & { statusCode: number } => {
  if (!(error instanceof Error) || error instanceof AppError) return false;
  const { statusCode, type } = error as Error & { statusCode?: unknown; type?: unknown };
  return (
    typeof type === 'string' &&
    typeof statusCode === 'number' &&
    statusCode >= 400 &&
    statusCode < 500
  );
};

const POSTGRES_BAD_INPUT_CODES = new Set([
  '22P02',
  '22P05',
  '22021',
  '22001',
  '22003',
  '22007',
  '22008',
]);

const rejectedInputCode = (error: unknown): string | undefined => {
  if (!(error instanceof QueryFailedError)) return undefined;
  const code = String((error.driverError as { code?: unknown }).code);
  return POSTGRES_BAD_INPUT_CODES.has(code) ? code : undefined;
};

const normalizeError = (error: unknown): unknown => {
  if (error instanceof MulterError) {
    if (MULTER_PAYLOAD_TOO_LARGE_CODES.has(error.code)) {
      return new AppError({
        message: MULTER_413_MESSAGES[error.code] ?? 'Payload too large',
        statusCode: 413,
        code: 'PAYLOAD_TOO_LARGE',
      });
    }

    return new AppError({
      message: error.message,
      statusCode: 400,
      code: 'BAD_REQUEST',
      inputRejected: true,
    });
  }

  if (isBodyReadError(error)) {
    const tooLarge = error.statusCode === 413;
    return new AppError({
      message: tooLarge ? 'Payload too large' : 'Malformed request body',
      statusCode: error.statusCode,
      code: tooLarge ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST',
      inputRejected: true,
    });
  }

  if (error instanceof URIError || rejectedInputCode(error)) {
    return new AppError({
      message: 'Malformed request',
      statusCode: 400,
      code: 'BAD_REQUEST',
    });
  }

  return error;
};

const buildPayload = (error: unknown, requestId: string | undefined): ErrorResponseShape => {
  const isKnown = isAppErrorLike(error);
  return {
    error: {
      code: isKnown ? error.code : 'INTERNAL_ERROR',
      message: isKnown ? error.message : 'Internal server error',
      requestId,
      ...(isKnown && error.details ? { details: error.details } : {}),
    },
  };
};

const applyResponseHeaders = (res: Response, error: unknown): void => {
  if (!isAppErrorLike(error) || !error.headers) return;
  for (const [name, value] of Object.entries(error.headers)) {
    res.setHeader(name, value);
  }
};

const logServerError = (error: unknown, req: Request, requestId: string | undefined): void => {
  captureExceptionWithContext(error, {
    requestId,
    method: req.method,
    path: req.originalUrl,
  });
  logger.error('request_failed', {
    requestId,
    method: req.method,
    path: req.originalUrl,
    statusCode: isAppErrorLike(error) ? error.statusCode : 500,
    error: errorMessage(error),
  });
};

const logAuth4xx = (
  error: unknown,
  req: Request,
  requestId: string | undefined,
  statusCode: number,
): void => {
  if (statusCode < 400 || statusCode >= 500) return;
  if (!req.originalUrl.startsWith('/api/auth/')) return;
  logger.warn('auth_4xx', {
    requestId,
    method: req.method,
    path: req.originalUrl,
    statusCode,
    code: isAppErrorLike(error) ? error.code : 'UNKNOWN',
    message: isAppErrorLike(error) ? error.message : undefined,
  });
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const normalizedError = normalizeError(error);
  const requestId = (req as { requestId?: string } | undefined)?.requestId ?? undefined;
  const statusCode = isAppErrorLike(normalizedError) ? normalizedError.statusCode : 500;

  if (statusCode >= 500) {
    logServerError(normalizedError, req, requestId);
  } else {
    logAuth4xx(normalizedError, req, requestId, statusCode);
  }
  const code = rejectedInputCode(error);
  if (code) {
    logger.warn('query_input_rejected', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      code,
    });
  }

  applyResponseHeaders(res, normalizedError);
  markInputRejected(res, isAppErrorLike(normalizedError) && normalizedError.inputRejected);
  res.status(statusCode).json(buildPayload(normalizedError, requestId));
};
