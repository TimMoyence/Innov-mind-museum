import { guestRepository } from '@modules/auth/useCase';
import { guestTrialFull } from '@modules/auth/useCase/guest/guestTrial.useCase';
import { AppError } from '@shared/errors/app.error';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { takeToday } from '@shared/rate-limit/daily-count';

import type { CountedUnit } from '@shared/middleware/redis-rate-limit-store';
import type { NextFunction, Request, Response } from 'express';

const QUESTIONS_PER_DAY = 1_000;

interface GuideAnswer {
  degraded?: boolean;
  metadata?: { refusalReason?: string };
}

const REFUSED_BEFORE_GUIDE = new Set([403, 404]);

const isRefusedBeforeGuide = (res: Response, body: GuideAnswer): boolean =>
  res.locals.inputRejected === true ||
  REFUSED_BEFORE_GUIDE.has(res.statusCode) ||
  body.metadata?.refusalReason === 'consent_required';

const isAnswered = (res: Response, body: GuideAnswer): boolean =>
  res.statusCode < 400 && !body.degraded && !isRefusedBeforeGuide(res, body);

const returnUnansweredQuestion = (
  res: Response,
  guestId: number,
  shared: CountedUnit | null,
): void => {
  const sendJson = res.json.bind(res);
  res.json = (body: GuideAnswer): Response => {
    res.json = sendJson;
    if (isAnswered(res, body)) return sendJson(body);
    if (isRefusedBeforeGuide(res, body)) void shared?.release();
    void guestRepository
      .returnQuestion(guestId)
      .catch((error: unknown) => {
        logger.error('guest_question_return_failed', { guestId, error: errorMessage(error) });
      })
      .then(() => sendJson(body));
    return res;
  };
};

export const guestQuestionLimit = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { user } = req;
  if (!user?.guest) {
    next();
    return;
  }
  if (!(await guestRepository.takeQuestion(user.id))) {
    throw new AppError({
      message: 'The trial questions are used up',
      statusCode: 403,
      code: 'GUEST_LIMIT_REACHED',
    });
  }
  const shared = await takeToday('guest-question');
  returnUnansweredQuestion(res, user.id, shared);
  if (!shared || shared.count > QUESTIONS_PER_DAY) throw guestTrialFull();
  next();
};
