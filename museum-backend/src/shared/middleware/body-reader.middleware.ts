import { MulterError } from 'multer';

import { invalidInput } from '@shared/errors/app.error';

import type { Request, RequestHandler } from 'express';

const isUnreadable = (error: unknown): boolean =>
  error instanceof Error && !(error instanceof MulterError) && !('statusCode' in error);

const isIgnoredContent = ({ body, headers }: Request): boolean =>
  body === undefined &&
  (headers['transfer-encoding'] !== undefined || Number(headers['content-length'] ?? 0) > 0) &&
  !headers['content-type']?.toLowerCase().startsWith('multipart/');

export const bodyReader =
  (read: RequestHandler): RequestHandler =>
  (req, res, next) => {
    const done = (error?: unknown): void => {
      const refused = isUnreadable(error) || (!error && isIgnoredContent(req));
      req.body ??= {};
      next(refused ? invalidInput('Malformed request body') : error);
    };
    try {
      read(req, res, done);
    } catch (error) {
      done(error);
    }
  };
