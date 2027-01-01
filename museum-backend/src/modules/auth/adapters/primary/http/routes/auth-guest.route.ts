import { Router, type Request, type Response } from 'express';

import { knownNetworksUseCase } from '@modules/admin/useCase';
import { auditOwnAccount } from '@modules/auth/adapters/primary/http/helpers/auth-route.helpers';
import {
  openGuestSchema,
  refreshSchema,
} from '@modules/auth/adapters/primary/http/schemas/auth.schemas';
import { guestTrialUseCase } from '@modules/auth/useCase';
import { buildChatMediaPurgerFromEnv } from '@modules/chat/jobs/chat-media-purger';
import { forgetSessionPages, forgetVisit } from '@modules/chat/useCase/session/session-cache';
import { AUDIT_AUTH_GUEST_OPENED } from '@shared/audit/audit.types';
import { requireUser } from '@shared/http/requireUser';
import {
  isAuthenticated,
  isAuthenticatedOrGuest,
} from '@shared/middleware/authenticated.middleware';
import { byIp } from '@shared/middleware/rate-limit.middleware';
import { validateBody } from '@shared/middleware/validate-body.middleware';

import type { FileEraser } from '@modules/auth/domain/guest/guest.repository.interface';
import type { CacheService } from '@shared/cache/cache.port';

export const createGuestRouter = (
  cache?: CacheService,
  files: FileEraser = buildChatMediaPurgerFromEnv(),
): Router => {
  const router = Router();

  router.post('/', validateBody(openGuestSchema), async (req: Request, res: Response) => {
    const session = await guestTrialUseCase.open(byIp(req));
    await auditOwnAccount(req, session.user.id, AUDIT_AUTH_GUEST_OPENED);
    if (req.ip !== undefined) await knownNetworksUseCase.signalGuestBurst(req.ip);
    res.status(201).json(session);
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

  router.delete('/conversations', isAuthenticatedOrGuest, async (req: Request, res: Response) => {
    const guest = requireUser(req);
    const erased = await guestTrialUseCase.eraseVisit(guest.id, files);
    await forgetVisit(cache, guest.id, erased);
    res.status(200).json({ conversations: erased.conversations.length });
  });

  return router;
};
