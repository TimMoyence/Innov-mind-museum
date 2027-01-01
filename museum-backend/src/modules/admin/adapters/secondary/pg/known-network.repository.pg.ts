import { Not } from 'typeorm';

import { KnownNetwork } from '@modules/admin/domain/audience/knownNetwork.entity';
import { notPublic } from '@modules/admin/domain/audience/network-range';
import { unmappedIp } from '@shared/audit/audit-ip-anonymizer.job';
import {
  AUDIT_AUTH_GUEST_OPENED,
  AUDIT_AUTH_REGISTER,
  AUDIT_AUTH_SOCIAL_LOGIN,
} from '@shared/audit/audit.types';

import { knownAt, peopleWithAudience, touchesPrivateNetwork } from './audience.sql';

import type {
  GuestBurstDTO,
  KnownNetworkDTO,
  KnownNetworkInput,
  KnownTestAccounts,
} from '@modules/admin/domain/audience/audience';
import type { IKnownNetworkRepository } from '@modules/admin/domain/audience/audience.repository.interface';
import type { DataSource, Repository } from 'typeorm';

const mapNetwork = (known: KnownNetwork): KnownNetworkDTO => ({
  id: known.id,
  network: known.network,
  name: known.name,
  audience: known.audience,
  source: known.source === 'delivered' ? 'delivered' : 'entered',
  updatedAt: known.updatedAt.toISOString(),
});

const BURST_SIZE = 3;
const BURST_WINDOW_MS = 24 * 3_600_000;

export class KnownNetworkRepositoryPg implements IKnownNetworkRepository {
  private readonly networks: Repository<KnownNetwork>;

  constructor(private readonly dataSource: DataSource) {
    this.networks = dataSource.getRepository(KnownNetwork);
  }

  async list(): Promise<KnownNetworkDTO[]> {
    const known = await this.networks.find({
      where: { source: Not('github') },
      order: { name: 'ASC', id: 'ASC' },
    });
    return known.map(mapNetwork);
  }

  async save({ network, name, audience }: KnownNetworkInput): Promise<KnownNetworkDTO> {
    const rows = await this.dataSource.query<{ id: number }[]>(
      `INSERT INTO known_networks (network, name, audience, source)
       SELECT network($1::inet), $2, $3, 'entered'
        WHERE NOT (${touchesPrivateNetwork('$1::inet')})
       ON CONFLICT (network) WHERE source <> 'github'
       DO UPDATE SET name = EXCLUDED.name, audience = EXCLUDED.audience, updated_at = NOW()
       RETURNING id`,
      [network, name, audience],
    );
    const saved = rows.at(0);
    if (!saved) throw notPublic();
    return mapNetwork(await this.networks.findOneByOrFail({ id: saved.id }));
  }

  async remove(id: number): Promise<KnownNetworkInput | null> {
    const [rows] = await this.dataSource.query<[KnownNetworkInput[], number]>(
      `DELETE FROM known_networks WHERE id = $1 AND source <> 'github'
       RETURNING network, name, audience`,
      [id],
    );
    return rows.at(0) ?? null;
  }

  async guestBursts(ip?: string): Promise<GuestBurstDTO[]> {
    return await this.dataSource.query<GuestBurstDTO[]>(
      `SELECT opening.network::text AS network, COUNT(*)::int AS guests
         FROM (SELECT network(set_masklen(address.ip, CASE family(address.ip) WHEN 4 THEN 32 ELSE 64 END)) AS network
                 FROM (SELECT ${unmappedIp('log.ip')} AS ip, log.created_at
                         FROM audit_logs log
                        WHERE log.action = $1 AND log.created_at > $2 AND log.ip IS NOT NULL) address
                WHERE NOT (${touchesPrivateNetwork('address.ip')})
                  AND NOT EXISTS (
                    SELECT 1 FROM known_networks known
                     WHERE ${knownAt('known', 'address.ip', 'address.created_at')})) opening
        WHERE $3::inet IS NULL OR ${unmappedIp('$3::inet')} <<= opening.network
        GROUP BY opening.network
       HAVING COUNT(*) >= $4
        ORDER BY guests DESC, opening.network`,
      [AUDIT_AUTH_GUEST_OPENED, new Date(Date.now() - BURST_WINDOW_MS), ip ?? null, BURST_SIZE],
    );
  }

  async hasGithub(): Promise<boolean> {
    return await this.networks.existsBy({ source: 'github' });
  }

  async replaceGithub(ranges: readonly string[], now: Date): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `INSERT INTO known_networks (network, name, audience, source, created_at, updated_at)
         SELECT DISTINCT network(range::inet), 'GitHub', 'automated', 'github',
                $2::timestamptz, $2::timestamptz
           FROM UNNEST($1::text[]) AS range
         ON CONFLICT (network) WHERE source = 'github'
         DO UPDATE SET retired_at = NULL, updated_at = EXCLUDED.updated_at`,
        [ranges, now],
      );
      await manager.query(
        `UPDATE known_networks SET retired_at = $1
          WHERE source = 'github' AND retired_at IS NULL AND updated_at <> $1`,
        [now],
      );
    });
  }

  async purgeUnused(knownAccounts: KnownTestAccounts): Promise<number> {
    const [, removed] = await this.dataSource.query<[unknown[], number]>(
      `DELETE FROM known_networks old
        WHERE old.source = 'entered' AND old.updated_at < NOW() - INTERVAL '13 months'
          AND old.id NOT IN (
            SELECT UNNEST(person.network_ids)
              FROM (${peopleWithAudience(knownAccounts)}) person)
          AND NOT EXISTS (
            SELECT 1 FROM audit_logs opening
             WHERE opening.action = ANY($1) AND ${unmappedIp('opening.ip')} <<= old.network
               AND opening.created_at >= NOW() - INTERVAL '13 months')`,
      [[AUDIT_AUTH_GUEST_OPENED, AUDIT_AUTH_REGISTER, AUDIT_AUTH_SOCIAL_LOGIN]],
    );
    return removed;
  }
}
