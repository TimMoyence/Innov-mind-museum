import { type Request, type Response, Router } from 'express';

import { extendTimeoutForUpload } from '@modules/chat/adapters/primary/http/helpers/chat-route.helpers';
import {
  siteQuestionSchema,
  type SiteQuestionBody,
} from '@modules/chat/adapters/primary/http/schemas/site-question.schemas';
import { reserveSiteQuestion } from '@modules/chat/useCase/site/site-question.quota';
import { byIp } from '@shared/middleware/rate-limit.middleware';
import { validateBody } from '@shared/middleware/validate-body.middleware';

import type { SiteQuestionService } from '@modules/chat/useCase/site/site-question.service';

export const createSiteQuestionRouter = (service: () => SiteQuestionService): Router => {
  const router = Router();
  router.post(
    '/questions',
    validateBody(siteQuestionSchema),
    extendTimeoutForUpload,
    async (req: Request, res: Response): Promise<void> => {
      const { artwork, question, locale } = req.body as SiteQuestionBody;
      const remaining = await reserveSiteQuestion(byIp(req));
      const answer = await service().ask({
        artwork,
        question,
        locale,
        requestId: req.requestId,
      });
      res.json({ ...answer, remaining });
    },
  );
  return router;
};
