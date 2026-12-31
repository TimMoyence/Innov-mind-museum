import { getTelemetryPort } from '@modules/telemetry/composition/telemetry.module';
import { logger } from '@shared/logger/logger';
import { env } from '@src/config/env';

import type { NextFunction, Request, Response } from 'express';

export interface VisitDays {
  sessionsMonthCount: number;
  visitDayStartedAt: Date | null;
}

export interface MonthlyQuotaUserRow extends VisitDays {
  id: number;
  tier: 'free' | 'premium';
}

export interface MonthlyQuotaRepo {
  loadUser(userId: number): Promise<MonthlyQuotaUserRow | null>;
  tryConsume(
    userId: number,
    now: Date,
    limit: number,
  ): Promise<{ sessionsMonthCount: number; visitDayStartedAt: Date } | null>;
  keepDayCounted?(userId: number, openedAt: Date): Promise<void>;
  revertConsume?(userId: number, openedAt: Date, before: VisitDays): Promise<void>;
}

let repo: MonthlyQuotaRepo | null = null;

export const setMonthlyQuotaRepo = (next: MonthlyQuotaRepo | null): void => {
  repo = next;
  if (next === null) {
    loggedHits.clear();
  }
};

const loggedHits = new Set<string>();

export const firstOfUtcMonth = (date: Date): Date =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));

const firstOfNextUtcMonthIso = (): string => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
};

const utcMonthKey = (d: Date): string => {
  return `${String(d.getUTCFullYear())}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

const resolveLimit = (): number => {
  const configured = env.freeTierMonthlySessionLimit;
  return Number.isFinite(configured) && configured > 0 ? configured : 3;
};

const logHitOnce = (
  userId: number,
  monthStart: Date,
  currentCount: number,
  limit: number,
): void => {
  const dedupKey = `${String(userId)}:${utcMonthKey(monthStart)}`;
  if (loggedHits.has(dedupKey)) return;
  loggedHits.add(dedupKey);
  logger.info('quota_check_hit_limit', {
    userId,
    monthStart: monthStart.toISOString(),
    currentCount,
    limit,
  });
};

const emitQuotaExceeded = async (limit: number): Promise<void> => {
  try {
    await getTelemetryPort().emit({
      name: 'quota_exceeded',
      url: 'app://musaium/api/chat/sessions',
      domain: env.plausible?.domain ?? 'musaium',
      props: {
        tier: 'free',
        limit,
      },
    });
  } catch (err) {
    logger.warn('telemetry_emit_failed_in_quota_gate', {
      error: err instanceof Error ? err.message : 'unknown',
    });
  }
};

const respondQuotaExceeded = (res: Response, currentCount: number, limit: number): void => {
  res.status(402).json({
    code: 'QUOTA_EXCEEDED',
    tier: 'free',
    currentCount,
    limit,
    resetAt: firstOfNextUtcMonthIso(),
    message: 'Monthly free-tier visit-day limit reached',
  });
};

export const monthlySessionQuota = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const user = req.user;
  if (!user?.id || user.guest) {
    next();
    return;
  }

  if (!repo) {
    logger.warn('monthly_quota_repo_unwired', { userId: user.id });
    next();
    return;
  }

  const row = await repo.loadUser(user.id);
  if (!row || row.tier === 'premium') {
    next();
    return;
  }

  const limit = resolveLimit();
  const now = new Date();
  const consumeRepo = repo;
  const consumed = await consumeRepo.tryConsume(user.id, now, limit);

  if (consumed) {
    const openedAt = consumed.visitDayStartedAt;
    const settleVisitDay = async (): Promise<void> => {
      if (res.statusCode < 400) {
        await consumeRepo.keepDayCounted?.(user.id, openedAt);
      } else if (openedAt.getTime() === now.getTime()) {
        await consumeRepo.revertConsume?.(user.id, openedAt, row);
      }
    };
    res.on('finish', () => {
      settleVisitDay().catch((err: unknown) => {
        logger.warn('monthly_quota_settle_failed', {
          userId: user.id,
          openedAt: openedAt.toISOString(),
          error: err instanceof Error ? err.message : 'unknown',
        });
      });
    });
    next();
    return;
  }

  logHitOnce(user.id, firstOfUtcMonth(now), row.sessionsMonthCount, limit);
  await emitQuotaExceeded(limit);
  respondQuotaExceeded(res, row.sessionsMonthCount, limit);
};
