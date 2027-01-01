import { createHash } from 'node:crypto';

import { remember, repliesPrefix } from '@modules/chat/useCase/message/idempotency.store';
import { isLlmCostRefunded, refundLlmCost } from '@shared/middleware/llm-cost-guard.middleware';
import { parseStringParam } from '@shared/middleware/parseStringParam';

import type { NextFunction, Request, RequestHandler, Response } from 'express';

const IDEMPOTENCY_HEADER = 'idempotency-key';

const MAX_RAW_KEY_LENGTH = 200;

const boundKeySegment = (rawKey: string): string =>
  rawKey.length > MAX_RAW_KEY_LENGTH ? createHash('sha256').update(rawKey).digest('hex') : rawKey;

interface CapturedResponse {
  status: number;
  body: unknown;
  free?: true;
}

const buildScopedKey = (rawKey: string, userId: number | undefined, scope: string): string =>
  `${repliesPrefix(userId)}${scope}:${boundKeySegment(rawKey)}`;

const isReplayable = (captured: CapturedResponse | null): boolean =>
  captured !== null && captured.status >= 200 && captured.status < 300;

const captureDownstream = (res: Response, next: NextFunction): Promise<CapturedResponse | null> =>
  new Promise<CapturedResponse | null>((resolve) => {
    let settled = false;
    const settle = (value: CapturedResponse | null): void => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const originalJson = res.json.bind(res);
    res.json = (body: unknown): Response => {
      settle({ status: res.statusCode, body, ...(isLlmCostRefunded(res) && { free: true }) });
      return originalJson(body);
    };
    res.on('finish', () => {
      settle(null);
    });
    next();
  });

const idempotencyHandler: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const rawKey = req.get(IDEMPOTENCY_HEADER);

  if (!rawKey) {
    next();
    return;
  }

  const scope = parseStringParam(req, 'id') ?? req.path;
  const scopedKey = buildScopedKey(rawKey, req.user?.id, scope);

  void (async () => {
    const request = { isHandledHere: false };
    const captured = await remember<CapturedResponse | null>(
      scopedKey,
      () => {
        request.isHandledHere = true;
        return captureDownstream(res, next);
      },
      isReplayable,
    );

    if (request.isHandledHere) return;
    if (!captured) {
      next();
      return;
    }
    if (captured.free) refundLlmCost(res);
    res.status(captured.status).json(captured.body);
  })();
};

export const idempotencyMiddleware = (): RequestHandler => idempotencyHandler;
