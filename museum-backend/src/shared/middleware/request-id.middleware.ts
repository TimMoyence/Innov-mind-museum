import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { RequestHandler } from 'express';

const REQUEST_ID_HEADER = 'x-request-id';
const requestIdSchema = z.guid();

export const requestIdMiddleware: RequestHandler = (req, res, next) => {
  const inbound = req.header(REQUEST_ID_HEADER);
  const { data: requestId = randomUUID() } = requestIdSchema.safeParse(inbound);

  (req as { requestId?: string }).requestId = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
};
