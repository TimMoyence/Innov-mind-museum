import { User } from '@modules/auth/domain/user/user.entity';
import { firstOfUtcMonth } from '@shared/middleware/monthly-session-quota.middleware';

import type {
  MonthlyQuotaRepo,
  MonthlyQuotaUserRow,
  VisitDays,
} from '@shared/middleware/monthly-session-quota.middleware';
import type { DataSource } from 'typeorm';

const VISIT_DAY_IS_OPEN = `(
  "visit_day_started_at" > $2::timestamptz - INTERVAL '24 hours'
  AND "visit_day_started_at" < $2::timestamptz + INTERVAL '24 hours'
)`;

export class PgMonthlyQuotaRepo implements MonthlyQuotaRepo {
  constructor(private readonly dataSource: DataSource) {}

  async loadUser(userId: number): Promise<MonthlyQuotaUserRow | null> {
    const repo = this.dataSource.getRepository(User);
    const row = await repo.findOne({
      where: { id: userId },
      select: ['id', 'tier', 'sessionsMonthCount', 'visitDayStartedAt'],
    });
    if (!row) return null;
    return {
      id: row.id,
      tier: row.tier,
      sessionsMonthCount: row.sessionsMonthCount,
      visitDayStartedAt: row.visitDayStartedAt ?? null,
    };
  }

  async tryConsume(
    userId: number,
    now: Date,
    limit: number,
  ): Promise<{ sessionsMonthCount: number; visitDayStartedAt: Date } | null> {
    interface QuotaRow {
      sessions_month_count: number;
      visit_day_started_at: Date;
    }
    const result: unknown = await this.dataSource.query(
      `UPDATE "users"
            SET "sessions_month_count" =
                  CASE
                    WHEN ${VISIT_DAY_IS_OPEN} THEN "sessions_month_count"
                    WHEN "visit_day_started_at" >= $3 THEN "sessions_month_count" + 1
                    ELSE 1
                  END,
                "visit_day_started_at" =
                  CASE WHEN ${VISIT_DAY_IS_OPEN} THEN "visit_day_started_at" ELSE $2 END
          WHERE "id" = $1
            AND "tier" = 'free'
            AND (
              "visit_day_started_at" IS NULL
              OR "visit_day_started_at" < $3
              OR "sessions_month_count" < $4
              OR ${VISIT_DAY_IS_OPEN}
            )
          RETURNING "sessions_month_count", "visit_day_started_at"`,
      [userId, now, firstOfUtcMonth(now), limit],
    );

    const rows: QuotaRow[] =
      Array.isArray(result) && Array.isArray(result[0])
        ? (result[0] as QuotaRow[])
        : ((result as QuotaRow[] | undefined) ?? []);
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const row = rows[0];
    return {
      sessionsMonthCount: row.sessions_month_count,
      visitDayStartedAt: new Date(row.visit_day_started_at),
    };
  }

  async keepDayCounted(userId: number, openedAt: Date): Promise<void> {
    await this.dataSource.query(
      `UPDATE "users"
            SET "sessions_month_count" =
                  CASE WHEN "visit_day_started_at" >= $3 THEN "sessions_month_count" + 1 ELSE 1 END,
                "visit_day_started_at" = $2
          WHERE "id" = $1
            AND "tier" = 'free'
            AND ("visit_day_started_at" IS NULL OR "visit_day_started_at" < $2)`,
      [userId, openedAt, firstOfUtcMonth(openedAt)],
    );
  }

  async revertConsume(userId: number, openedAt: Date, before: VisitDays): Promise<void> {
    await this.dataSource.query(
      `UPDATE "users"
            SET "sessions_month_count" = $3,
                "visit_day_started_at" = $4
          WHERE "id" = $1
            AND "visit_day_started_at" = $2
            AND NOT EXISTS (
              SELECT 1 FROM "chat_sessions" WHERE "userId" = $1 AND "createdAt" >= $2
            )`,
      [userId, openedAt, before.sessionsMonthCount, before.visitDayStartedAt],
    );
  }
}
