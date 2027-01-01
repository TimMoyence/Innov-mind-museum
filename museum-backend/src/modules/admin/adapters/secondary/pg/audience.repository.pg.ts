import { peopleWithAudience } from './audience.sql';

import type {
  Audience,
  AudienceChoice,
  AudienceReasonKind,
  KnownTestAccounts,
  PersonAudience,
} from '@modules/admin/domain/audience/audience';
import type { IAudienceRepository } from '@modules/admin/domain/audience/audience.repository.interface';
import type { DataSource } from 'typeorm';

interface AudienceRow {
  audience: Audience;
  reason: AudienceReasonKind;
  network: string | null;
}

export class AudienceRepositoryPg implements IAudienceRepository {
  private readonly people: string;

  constructor(
    private readonly dataSource: DataSource,
    knownAccounts: KnownTestAccounts,
  ) {
    this.people = peopleWithAudience(knownAccounts);
  }

  async find(personId: number): Promise<PersonAudience | null> {
    const rows = await this.dataSource.query<AudienceRow[]>(
      `SELECT person.* FROM (${this.people}) person WHERE person.id = $1`,
      [personId],
    );
    const row = rows.at(0);
    return row
      ? { audience: row.audience, reason: { kind: row.reason, network: row.network } }
      : null;
  }

  async choose(
    personId: number,
    choice: AudienceChoice | null,
  ): Promise<{ previous: AudienceChoice | null } | null> {
    const [rows] = await this.dataSource.query<[{ previous: AudienceChoice | null }[], number]>(
      `UPDATE users SET audience_choice = $2
         FROM (SELECT id, audience_choice AS previous FROM users
                WHERE id = $1 AND deleted_at IS NULL FOR UPDATE) before
        WHERE users.id = before.id
        RETURNING before.previous`,
      [personId, choice],
    );
    return rows.at(0) ?? null;
  }
}
