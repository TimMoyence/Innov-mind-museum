import { type Request, type Response, Router } from 'express';

import {
  chooseAudienceSchema,
  saveNetworkSchema,
} from '@modules/admin/adapters/primary/http/schemas/admin.schemas';
import { chooseAudienceUseCase, knownNetworksUseCase } from '@modules/admin/useCase';
import { UserRole } from '@modules/auth/domain/user/user-role';
import { requireUser } from '@shared/http/requireUser';
import { isAuthenticated } from '@shared/middleware/authenticated.middleware';
import { idParam } from '@shared/middleware/idParam';
import { requireRole } from '@shared/middleware/require-role.middleware';
import { validateBody } from '@shared/middleware/validate-body.middleware';

import type { Actor } from '@modules/admin/useCase/audience/knownNetworks.useCase';
import type { z } from 'zod';

const audienceRouter: Router = Router();
const ownerOnly = [isAuthenticated, requireRole(UserRole.SUPER_ADMIN)];

const actorOf = (req: Request): Actor => ({
  actorId: requireUser(req).id,
  ip: req.ip,
  requestId: req.requestId,
});

audienceRouter.patch(
  '/users/:id/audience',
  ownerOnly,
  validateBody(chooseAudienceSchema),
  async (req: Request, res: Response) => {
    const { choice } = req.body as z.infer<typeof chooseAudienceSchema>;
    res.json(await chooseAudienceUseCase.execute(idParam(req), choice, actorOf(req)));
  },
);

audienceRouter.get('/networks', ownerOnly, async (_req: Request, res: Response) => {
  const [networks, bursts] = await Promise.all([
    knownNetworksUseCase.list(),
    knownNetworksUseCase.guestBursts(),
  ]);
  res.json({ networks, bursts });
});

audienceRouter.post(
  '/networks',
  ownerOnly,
  validateBody(saveNetworkSchema),
  async (req: Request, res: Response) => {
    const input = req.body as z.infer<typeof saveNetworkSchema>;
    res.status(201).json({ network: await knownNetworksUseCase.save(input, actorOf(req)) });
  },
);

audienceRouter.delete('/networks/:id', ownerOnly, async (req: Request, res: Response) => {
  await knownNetworksUseCase.remove(idParam(req), actorOf(req));
  res.status(204).end();
});

export default audienceRouter;
