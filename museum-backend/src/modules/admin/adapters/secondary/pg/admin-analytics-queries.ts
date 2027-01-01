import { ArtworkMatch } from '@modules/chat/domain/art-keyword/artworkMatch.entity';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { ChatSession } from '@modules/chat/domain/session/chatSession.entity';
import { toCount } from '@shared/db/to-count';

import type {
  UsageAnalytics,
  UsageAnalyticsFilters,
  ContentAnalytics,
  ContentAnalyticsFilters,
  EngagementAnalytics,
  EngagementAnalyticsFilters,
  AnalyticsGranularity,
} from '@modules/admin/domain/admin/admin.types';
import type { DataSource, Repository } from 'typeorm';

function granularityToTrunc(g: AnalyticsGranularity): string {
  switch (g) {
    case 'daily':
      return 'day';
    case 'weekly':
      return 'week';
    case 'monthly':
      return 'month';
    default: {
      const _exhaustive: never = g;
      throw new Error(`unreachable granularity: ${String(_exhaustive)}`);
    }
  }
}

interface AnalyticsRepositories {
  dataSource: DataSource;
  sessionRepo: Repository<ChatSession>;
  messageRepo: Repository<ChatMessage>;
  visitors: string;
}

export async function queryUsageAnalytics(
  repos: AnalyticsRepositories,
  filters: UsageAnalyticsFilters,
): Promise<UsageAnalytics> {
  const granularity: AnalyticsGranularity = filters.granularity ?? 'daily';
  const trunc = granularityToTrunc(granularity);
  const days = filters.days ?? 30;

  const cutoff = new Date(Date.now() - days * 86_400_000);
  const buildDateFilter = (
    alias: string,
  ): { conditions: string[]; params: Record<string, unknown> } => {
    const conditions: string[] = [];
    const params: Record<string, unknown> = {};
    if (filters.from) {
      conditions.push(`${alias}."createdAt" >= :from`);
      params.from = filters.from;
    } else {
      conditions.push(`${alias}."createdAt" >= :cutoff`);
      params.cutoff = cutoff.toISOString();
    }
    if (filters.to) {
      conditions.push(`${alias}."createdAt" <= :to`);
      params.to = filters.to;
    }
    return { conditions, params };
  };

  const sessionFilter = buildDateFilter('session');
  const messageFilter = buildDateFilter('message');
  const activeFilter = buildDateFilter('session');

  const [sessionsResult, messagesResult, activeUsersResult] = await Promise.all([
    repos.sessionRepo
      .createQueryBuilder('session')
      .select(`date_trunc('${trunc}', session."createdAt")`, 'd')
      .addSelect('COUNT(*)', 'c')
      .where(sessionFilter.conditions.join(' AND '), sessionFilter.params)
      .andWhere(`session."userId" IN (${repos.visitors})`)
      .groupBy('d')
      .orderBy('d')
      .getRawMany<{ d: Date; c: string }>(),
    repos.messageRepo
      .createQueryBuilder('message')
      .select(`date_trunc('${trunc}', message."createdAt")`, 'd')
      .addSelect('COUNT(*)', 'c')
      .innerJoin('message.session', 'asked')
      .where(messageFilter.conditions.join(' AND '), messageFilter.params)
      .andWhere("message.role = 'user'")
      .andWhere(`asked."userId" IN (${repos.visitors})`)
      .groupBy('d')
      .orderBy('d')
      .getRawMany<{ d: Date; c: string }>(),
    repos.sessionRepo
      .createQueryBuilder('session')
      .select(`date_trunc('${trunc}', session."createdAt")`, 'd')
      .addSelect('COUNT(DISTINCT session."userId")', 'c')
      .where(
        activeFilter.conditions.join(' AND ') + ' AND session."userId" IS NOT NULL',
        activeFilter.params,
      )
      .andWhere(`session."userId" IN (${repos.visitors})`)
      .groupBy('d')
      .orderBy('d')
      .getRawMany<{ d: Date; c: string }>(),
  ]);

  const mapTs = (rows: { d: Date; c: string }[]) =>
    rows.map((r) => ({
      date: new Date(r.d).toISOString().slice(0, 10),
      count: Number.parseInt(r.c, 10),
    }));

  return {
    period: {
      from: filters.from ?? new Date(Date.now() - days * 86400000).toISOString().slice(0, 10),
      to: filters.to ?? new Date().toISOString().slice(0, 10),
    },
    granularity,
    sessionsCreated: mapTs(sessionsResult),
    messagesSent: mapTs(messagesResult),
    activeUsers: mapTs(activeUsersResult),
  };
}

const addDateFilters = (
  qb: { andWhere: (condition: string, params: Record<string, unknown>) => unknown },
  column: string,
  filters: { from?: string; to?: string },
): void => {
  if (filters.from) {
    qb.andWhere(`${column} >= :from`, { from: filters.from });
  }
  if (filters.to) {
    qb.andWhere(`${column} <= :to`, { to: filters.to });
  }
};

const REFUSED = `jsonb_path_exists(message.metadata, '$.citations[*] ? (@ starts with "policy:")')`;

async function queryGuardrailBlockRate(
  { messageRepo, visitors }: AnalyticsRepositories,
  filters: ContentAnalyticsFilters,
): Promise<number> {
  const qb = messageRepo
    .createQueryBuilder('message')
    .select('COUNT(*)', 'total')
    .addSelect(`COUNT(*) FILTER (WHERE ${REFUSED})`, 'refused')
    .innerJoin('message.session', 'answered')
    .where("message.role = 'assistant'")
    .andWhere(`answered."userId" IN (${visitors})`);
  addDateFilters(qb, 'message.createdAt', filters);

  const replies = await qb.getRawOne<{ total: string; refused: string }>();
  const total = toCount(replies?.total);
  return total > 0 ? toCount(replies?.refused) / total : 0;
}

export async function queryContentAnalytics(
  repos: AnalyticsRepositories,
  filters: ContentAnalyticsFilters,
): Promise<ContentAnalytics> {
  const topN = filters.limit ?? 10;

  const artworkQb = repos.dataSource
    .getRepository(ArtworkMatch)
    .createQueryBuilder('a')
    .select('a.title', 'title')
    .addSelect('a.artist', 'artist')
    .addSelect('COUNT(*)', 'c')
    .innerJoin('a.message', 'answer')
    .innerJoin('answer.session', 'visit')
    .where(`visit."userId" IN (${repos.visitors})`)
    .groupBy('a.title')
    .addGroupBy('a.artist')
    .orderBy('c', 'DESC')
    .limit(topN);

  addDateFilters(artworkQb, 'a.createdAt', filters);

  const museumQb = repos.sessionRepo
    .createQueryBuilder('session')
    .select('session.museumName', 'name')
    .addSelect('COUNT(*)', 'c')
    .where('session.museumName IS NOT NULL')
    .andWhere(`session."userId" IN (${repos.visitors})`)
    .groupBy('session.museumName')
    .orderBy('c', 'DESC')
    .limit(topN);

  addDateFilters(museumQb, 'session.createdAt', filters);

  const [artworksResult, museumsResult, guardrailBlockRate] = await Promise.all([
    artworkQb.getRawMany<{ title: string | null; artist: string | null; c: string }>(),
    museumQb.getRawMany<{ name: string; c: string }>(),
    queryGuardrailBlockRate(repos, filters),
  ]);

  return {
    topArtworks: artworksResult.map((r) => ({
      title: r.title ?? 'Unknown',
      artist: r.artist ?? null,
      count: Number.parseInt(r.c, 10),
    })),
    topMuseums: museumsResult.map((r) => ({
      name: r.name,
      count: Number.parseInt(r.c, 10),
    })),
    guardrailBlockRate,
  };
}

const positionalDateFilters = (
  alias: string,
  { from, to }: { from?: string; to?: string },
): { sql: string; params: string[] } => {
  const params: string[] = [];
  let sql = '';
  for (const [operator, bound] of [
    ['>=', from],
    ['<=', to],
  ]) {
    if (!bound) continue;
    params.push(bound);
    sql += ` AND ${alias}."createdAt" ${operator} $${params.length}`;
  }
  return { sql, params };
};

export async function queryEngagementAnalytics(
  repos: AnalyticsRepositories,
  filters: EngagementAnalyticsFilters,
): Promise<EngagementAnalytics> {
  const avgMsgQb = repos.sessionRepo
    .createQueryBuilder('s')
    .select('COALESCE(AVG(sub.msg_count), 0)', 'avg_msg')
    .from((subQuery) => {
      const sq = subQuery
        .select('s.id', 'id')
        .addSelect("COUNT(m.id) FILTER (WHERE m.role = 'user')", 'msg_count')
        .from(ChatSession, 's')
        .leftJoin(ChatMessage, 'm', 'm."sessionId" = s.id')
        .where(`s."userId" IN (${repos.visitors})`)
        .andWhere('s.purged_at IS NULL')
        .groupBy('s.id');
      addDateFilters(sq, 's."createdAt"', filters);
      return sq;
    }, 'sub');

  const avgDurationQb = repos.sessionRepo
    .createQueryBuilder('s')
    .select('COALESCE(AVG(EXTRACT(EPOCH FROM (s."updatedAt" - s."createdAt")) / 60), 0)', 'avg_dur')
    .where(`s."userId" IN (${repos.visitors})`)
    .andWhere('s.purged_at IS NULL');
  addDateFilters(avgDurationQb, 's."createdAt"', filters);

  const returnRateMainQb = repos.sessionRepo
    .createQueryBuilder('s')
    .select('COUNT(DISTINCT s."userId")', 'total_unique')
    .where('s."userId" IS NOT NULL')
    .andWhere(`s."userId" IN (${repos.visitors})`);
  addDateFilters(returnRateMainQb, 's."createdAt"', filters);

  const returning = positionalDateFilters('sub', filters);

  const [avgMsgResult, avgDurationResult, totalUniqueResult, returningResult] = await Promise.all([
    avgMsgQb.getRawOne<{ avg_msg: string }>(),
    avgDurationQb.getRawOne<{ avg_dur: string }>(),
    returnRateMainQb.getRawOne<{ total_unique: string }>(),
    repos.dataSource.query(
      `SELECT COUNT(*) AS returning_users FROM (
           SELECT sub."userId"
           FROM "chat_sessions" sub
           WHERE sub."userId" IN (${repos.visitors})${returning.sql}
           GROUP BY sub."userId"
           HAVING COUNT(*) > 1
         ) t`,
      returning.params,
    ),
  ]);

  const totalUniqueUsers = toCount(totalUniqueResult?.total_unique);
  const returningUsers = toCount(returningResult[0]?.returning_users);

  return {
    avgMessagesPerSession: Number.parseFloat(avgMsgResult?.avg_msg ?? '0') || 0,
    avgSessionDurationMinutes: Number.parseFloat(avgDurationResult?.avg_dur ?? '0') || 0,
    returnUserRate: totalUniqueUsers > 0 ? returningUsers / totalUniqueUsers : 0,
    totalUniqueUsers,
    returningUsers,
  };
}
