import { toCount } from '@shared/db/to-count';

import { peopleWithAudience } from './audience.sql';

import type {
  Audience,
  AudienceReasonKind,
  KnownTestAccounts,
} from '@modules/admin/domain/audience/audience';
import type {
  AdminPersonDTO,
  AdminVisitDTO,
  AskedQuestionDTO,
  IPeopleRepository,
  ListUsersFilters,
} from '@modules/admin/domain/people/people';
import type { UserRole } from '@modules/auth/domain/user/user-role';
import type { PaginatedResult, PaginationParams } from '@shared/types/pagination';
import type { DataSource } from 'typeorm';

interface PersonRow {
  id: number;
  email: string | null;
  firstname: string | null;
  lastname: string | null;
  role: UserRole;
  museum_id: number | null;
  email_verified: boolean;
  suspended: boolean;
  tier: AdminPersonDTO['tier'];
  createdAt: Date;
  updatedAt: Date;
  guest: boolean;
  audience: Audience;
  reason: AudienceReasonKind;
  network: string | null;
  questions: string;
  last_activity: Date;
}

interface VisitRow {
  id: string;
  museum_name: string | null;
  title: string | null;
  last_question: Date;
  questions: string;
}

interface AskedRow {
  id: string;
  visit: string;
  text: string | null;
  with_photo: boolean;
  asked_at: Date;
}

type Counted<Row> = { total: string } & (Row | { [Column in keyof Row]: null });

const guestNumber = (search = ''): string =>
  search.replace(/^(?:invité|guest)\s*/i, '').replace(/^n°\s*/i, '');

const mapPerson = (row: PersonRow, withNetworkNames = false): AdminPersonDTO => ({
  id: row.id,
  email: row.email,
  firstname: row.firstname,
  lastname: row.lastname,
  role: row.role,
  museumId: row.museum_id,
  emailVerified: row.email_verified,
  suspended: row.suspended,
  tier: row.tier,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  guest: row.guest,
  audience: {
    audience: row.audience,
    reason: { kind: row.reason, network: withNetworkNames ? row.network : null },
  },
  questions: toCount(row.questions),
  lastActivityAt: row.last_activity.toISOString(),
});

const mapAsked = (row: AskedRow): AskedQuestionDTO => ({
  id: row.id,
  askedAt: row.asked_at.toISOString(),
  text: row.text,
  withPhoto: row.with_photo,
});

const pageOf = <Row extends { id: unknown }, Item>(
  rows: Counted<Row>[],
  { page, limit }: PaginationParams,
  map: (row: Row) => Item,
): PaginatedResult<Item> => {
  const total = toCount(rows.at(0)?.total);
  const found = rows.filter((row): row is { total: string } & Row => row.id !== null);
  return { data: found.map(map), total, page, limit, totalPages: Math.ceil(total / limit) };
};

export class PeopleRepositoryPg implements IPeopleRepository {
  private readonly people: string;

  constructor(
    private readonly dataSource: DataSource,
    knownAccounts: KnownTestAccounts = {},
  ) {
    this.people = `
      SELECT u.id, u.firstname, u.lastname, u.role, u.museum_id, u.email_verified, u.suspended,
             u.tier, u."createdAt", u."updatedAt",
             u.guest_since IS NOT NULL AS guest,
             CASE WHEN u.guest_since IS NULL THEN u.email END AS email,
             person.audience, person.reason, person.network,
             COALESCE(activity.questions, 0) AS questions,
             COALESCE(activity.last_question, u."createdAt") AS last_activity
        FROM (${peopleWithAudience(knownAccounts)}) person
        JOIN users u ON u.id = person.id
        LEFT JOIN (SELECT visit."userId" AS id, COUNT(*) AS questions,
                          MAX(asked."createdAt") AS last_question
                     FROM chat_messages asked
                     JOIN chat_sessions visit ON visit.id = asked."sessionId"
                    WHERE asked.role = 'user' AND visit.archived_at IS NULL
                    GROUP BY visit."userId") activity ON activity.id = u.id`;
  }

  async list({
    search,
    role,
    audience,
    withNetworkNames,
    pagination,
  }: ListUsersFilters): Promise<PaginatedResult<AdminPersonDTO>> {
    const rows = await this.dataSource.query<Counted<PersonRow>[]>(
      `WITH listed AS MATERIALIZED (
         SELECT * FROM (${this.people}) people
          WHERE ($1::text IS NULL OR people.audience = $1)
            AND ($2::text IS NULL OR people.role::text = $2)
            AND ($3::text IS NULL
                 OR (people.guest AND people.id::text = $4)
                 OR (NOT people.guest AND strpos(
                       LOWER(CONCAT_WS(' ', people.firstname, people.lastname, people.email)),
                       LOWER($3)) > 0)))
       SELECT counted.total, page.*
         FROM (SELECT COUNT(*) AS total FROM listed) counted
         LEFT JOIN (SELECT * FROM listed
                     ORDER BY last_activity DESC, id DESC LIMIT $5 OFFSET $6) page ON TRUE
        ORDER BY page.last_activity DESC, page.id DESC`,
      [
        audience ?? null,
        role ?? null,
        search ?? null,
        guestNumber(search),
        pagination.limit,
        (pagination.page - 1) * pagination.limit,
      ],
    );
    return pageOf(rows, pagination, (row) => mapPerson(row, withNetworkNames));
  }

  async find(personId: number, withNetworkNames?: boolean): Promise<AdminPersonDTO | null> {
    const rows = await this.dataSource.query<PersonRow[]>(
      `SELECT * FROM (${this.people}) people WHERE people.id = $1`,
      [personId],
    );
    const row = rows.at(0);
    return row ? mapPerson(row, withNetworkNames) : null;
  }

  async visits(
    personId: number,
    pagination: PaginationParams,
    withTexts: boolean,
  ): Promise<PaginatedResult<AdminVisitDTO>> {
    const rows = await this.dataSource.query<Counted<VisitRow>[]>(
      `WITH visits AS (
         SELECT visit.id, visit."museumName" AS museum_name, visit.title,
                MAX(asked."createdAt") AS last_question, COUNT(*) AS questions
           FROM chat_sessions visit
           JOIN chat_messages asked ON asked."sessionId" = visit.id AND asked.role = 'user'
          WHERE visit."userId" = $1 AND visit.archived_at IS NULL
          GROUP BY visit.id)
       SELECT counted.total, page.*
         FROM (SELECT COUNT(*) AS total FROM visits) counted
         LEFT JOIN (SELECT * FROM visits
                     ORDER BY last_question DESC, id LIMIT $2 OFFSET $3) page ON TRUE
        ORDER BY page.last_question DESC, page.id`,
      [personId, pagination.limit, (pagination.page - 1) * pagination.limit],
    );
    const asked = withTexts ? await this.askedIn(rows) : null;
    return pageOf(rows, pagination, (row) => ({
      id: row.id,
      museumName: row.museum_name,
      lastQuestionAt: row.last_question.toISOString(),
      questions: toCount(row.questions),
      title: withTexts ? row.title : null,
      asked: asked?.filter(({ visit }) => visit === row.id).map(mapAsked) ?? null,
    }));
  }

  private async askedIn(visits: { id: string | null }[]): Promise<AskedRow[]> {
    return await this.dataSource.query<AskedRow[]>(
      `SELECT id, "sessionId" AS visit, text, "imageRef" IS NOT NULL AS with_photo,
              "createdAt" AS asked_at
         FROM chat_messages
        WHERE "sessionId" = ANY($1::uuid[]) AND role = 'user'
        ORDER BY "createdAt", id`,
      [visits.map(({ id }) => id)],
    );
  }
}
