import { Router } from 'express';

import { selectArtworkForDate } from '@modules/daily-art/useCase/getDailyArtwork.useCase';
import { resolveLocale } from '@shared/i18n/locale';

import type { Request, Response } from 'express';

export const createDailyArtRouter = (): Router => {
  const dailyArtRouter: Router = Router();

  dailyArtRouter.get('/', (req: Request, res: Response) => {
    const localeQuery = typeof req.query.locale === 'string' ? req.query.locale : undefined;
    const locale = resolveLocale([localeQuery, req.headers['accept-language']]);

    res.json({ artwork: selectArtworkForDate(new Date(), locale) });
  });

  return dailyArtRouter;
};
