import { Router, type Request, type Response } from 'express';

import {
  openGuestSchema,
  refreshSchema,
} from '@modules/auth/adapters/primary/http/schemas/auth.schemas';
import { guestTrialUseCase } from '@modules/auth/useCase';
import { forgetSessionPages } from '@modules/chat/useCase/session/session-cache';
import { requireUser } from '@shared/http/requireUser';
import { isAuthenticated } from '@shared/middleware/authenticated.middleware';
import { byIp } from '@shared/middleware/rate-limit.middleware';
import { validateBody } from '@shared/middleware/validate-body.middleware';

import type { CacheService } from '@shared/cache/cache.port';

export const createGuestRouter = (cache?: CacheService): Router => {
  const router = Router();

  router.post('/', validateBody(openGuestSchema), async (req: Request, res: Response) => {
    res.status(201).json(await guestTrialUseCase.open(byIp(req)));
  });

  router.post(
    '/claim',
    isAuthenticated,
    validateBody(refreshSchema),
    async (req: Request, res: Response) => {
      const account = requireUser(req);
      const { refreshToken } = req.body as { refreshToken: string };
      const conversations = await guestTrialUseCase.claim(account.id, refreshToken);
      for (const id of conversations) await forgetSessionPages(cache, id, account.id);
      res.status(200).json({ conversations: conversations.length });
    },
  );

  return router;
};
