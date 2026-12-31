import { AppError } from '@shared/errors/app.error';

import type { User } from '@modules/auth/domain/user/user.entity';

const TRIAL_MS = 30 * 24 * 60 * 60 * 1000;

export const GUEST_QUESTIONS = 3;

export const invalidGuestSession = (): AppError =>
  new AppError({
    message: 'Invalid guest session',
    statusCode: 400,
    code: 'INVALID_GUEST_SESSION',
  });

export const trialEnd = (openedAt: Date): Date => new Date(openedAt.getTime() + TRIAL_MS);

export const lastExpiredOpening = (now: Date): Date => new Date(now.getTime() - TRIAL_MS);

export const visibleEmail = ({ email, guestSince }: Pick<User, 'email' | 'guestSince'>): string =>
  guestSince ? '' : email;
