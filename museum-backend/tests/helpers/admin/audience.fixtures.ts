import { randomUUID } from 'node:crypto';

import { User } from '@modules/auth/domain/user/user.entity';
import { AUDIT_CHAIN_GENESIS_HASH, computeRowHash } from '@shared/audit/audit-chain';
import { AuditLog } from '@shared/audit/auditLog.entity';
import ADDRESSES from 'tests/fixtures/addresses.json';

import type { AudienceRepositoryPg } from '@modules/admin/adapters/secondary/pg/audience.repository.pg';
import type { KnownNetworkInput } from '@modules/admin/domain/audience/audience';
import type { DataSource } from 'typeorm';

export const DAY = 24 * 3_600_000;

export const APPLE: KnownNetworkInput = {
  network: ADDRESSES.appleRange,
  name: 'Apple',
  audience: 'store_tester',
};

export const GOOGLE_RELAY: KnownNetworkInput = {
  network: ADDRESSES.googleRange,
  name: 'relais Google',
  audience: 'to_confirm',
};

export const HOME: KnownNetworkInput = {
  network: ADDRESSES.homeHost,
  name: 'Maison',
  audience: 'team',
};

export const monthsAgo = (months: number): Date => {
  const at = new Date();
  at.setMonth(at.getMonth() - months);
  return at;
};

export const seedTrace = async (
  dataSource: DataSource,
  actorId: number,
  ip: string,
  createdAt = new Date(),
  action = 'AUTH_REGISTER',
): Promise<void> => {
  const logs = dataSource.getRepository(AuditLog);
  const tail = await logs.find({ order: { createdAt: 'DESC', id: 'DESC' }, take: 1 });
  const prevHash = tail.at(0)?.rowHash ?? AUDIT_CHAIN_GENESIS_HASH;
  const row = {
    id: randomUUID(),
    actorId,
    action,
    targetType: 'user',
    targetId: String(actorId),
    metadata: null,
    createdAt,
  };
  await logs.insert({
    ...row,
    actorType: 'user',
    ip,
    prevHash,
    rowHash: computeRowHash(row, prevHash),
    hashVersion: 2,
  });
};

export const seedPerson = async (
  dataSource: DataSource,
  { ip, ...overrides }: Partial<User> & { ip?: string } = {},
): Promise<number> => {
  const users = dataSource.getRepository(User);
  const createdAt = overrides.createdAt ?? new Date();
  const { id } = await users.save(
    users.create({
      email: `personne-${randomUUID()}@test.musaium.dev`,
      email_verified: true,
      ...overrides,
      createdAt,
    }),
  );
  if (ip !== undefined) await seedTrace(dataSource, id, ip, createdAt);
  return id;
};

export const read = async (
  audiences: AudienceRepositoryPg,
  personId: number,
): Promise<[string, string, string | null] | null> => {
  const found = await audiences.find(personId);
  return found && [found.audience, found.reason.kind, found.reason.network];
};
