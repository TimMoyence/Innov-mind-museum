import { IsNull, MoreThan, Not } from 'typeorm';

import { AuthRefreshToken } from '@modules/auth/domain/refresh-token/authRefreshToken.entity';

import type {
  IRefreshTokenRepository,
  StoredRefreshTokenRow,
  InsertRefreshTokenInput,
} from '@modules/auth/domain/refresh-token/refresh-token.repository.interface';
import type { UserJwtPayload } from '@shared/types/auth/user-jwt-payload';
import type { DataSource, FindOptionsWhere, Repository, UpdateQueryBuilder } from 'typeorm';

export type {
  StoredRefreshTokenRow,
  InsertRefreshTokenInput,
} from '@modules/auth/domain/refresh-token/refresh-token.repository.interface';

const loadedUserId = (user: { id: number } | undefined): number | undefined => user?.id;

function toRow(entity: AuthRefreshToken): StoredRefreshTokenRow {
  const fallbackUserId = (entity as AuthRefreshToken & { userId?: number }).userId;
  const userId = loadedUserId(entity.user) ?? fallbackUserId;
  if (typeof userId !== 'number') {
    throw new Error('Refresh token row is missing userId');
  }

  return {
    id: entity.id,
    userId,
    jti: entity.jti,
    familyId: entity.familyId,
    tokenHash: entity.tokenHash,
    issuedAt: entity.issuedAt,
    expiresAt: entity.expiresAt,
    rotatedAt: entity.rotatedAt ?? null,
    revokedAt: entity.revokedAt ?? null,
    reuseDetectedAt: entity.reuseDetectedAt ?? null,
    replacedByTokenId: entity.replacedByTokenId ?? null,
    createdAt: entity.createdAt,
  };
}

export class RefreshTokenRepositoryPg implements IRefreshTokenRepository {
  private readonly repo: Repository<AuthRefreshToken>;
  private readonly dataSource: DataSource;

  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
    this.repo = dataSource.getRepository(AuthRefreshToken);
  }

  async insert(input: InsertRefreshTokenInput): Promise<StoredRefreshTokenRow> {
    const entity = this.repo.create({
      user: { id: input.userId } as AuthRefreshToken['user'],
      jti: input.jti,
      familyId: input.familyId,
      tokenHash: input.tokenHash,
      issuedAt: input.issuedAt,
      expiresAt: input.expiresAt,
    });

    const saved = await this.repo.save(entity);
    return toRow(saved);
  }

  async findByJti(jti: string): Promise<StoredRefreshTokenRow | null> {
    const entity = await this.repo.findOne({ where: { jti }, relations: { user: true } });
    return entity ? toRow(entity) : null;
  }

  async findLiveAccount(userId: number, familyId: string): Promise<UserJwtPayload | null> {
    const live = await this.repo.findOne({
      select: { id: true, user: { id: true, role: true, museumId: true, guestSince: true } },
      relations: { user: true },
      where: {
        familyId,
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
        user: { id: userId, suspended: false, deletedAt: IsNull() },
      },
    });
    return (
      live && {
        id: live.user.id,
        role: live.user.role,
        museumId: live.user.museumId,
        ...(live.user.guestSince && { guest: true }),
      }
    );
  }

  async rotate(params: {
    currentTokenId: string;
    next: InsertRefreshTokenInput;
  }): Promise<StoredRefreshTokenRow | null> {
    return await this.dataSource.transaction(async (manager) => {
      const tokenRepo = manager.getRepository(AuthRefreshToken);

      const claimed = await tokenRepo.update(
        { id: params.currentTokenId, rotatedAt: IsNull(), revokedAt: IsNull() },
        { rotatedAt: new Date() },
      );
      if (!claimed.affected) return null;

      const entity = tokenRepo.create({
        user: { id: params.next.userId } as AuthRefreshToken['user'],
        jti: params.next.jti,
        familyId: params.next.familyId,
        tokenHash: params.next.tokenHash,
        issuedAt: params.next.issuedAt,
        expiresAt: params.next.expiresAt,
      });

      const saved = await tokenRepo.save(entity);
      const nextRow = toRow(saved);

      await tokenRepo.update(params.currentTokenId, { replacedByTokenId: nextRow.id });

      return nextRow;
    });
  }

  async revokeByJti(jti: string): Promise<void> {
    await this.repo
      .createQueryBuilder()
      .update(AuthRefreshToken)
      .set({ revokedAt: () => 'COALESCE("revokedAt", NOW())' })
      .where('jti = :jti', { jti })
      .execute();
  }

  async deleteExpiredTokens(limit = 10000): Promise<number> {
    const result = await this.repo
      .createQueryBuilder()
      .delete()
      .from(AuthRefreshToken)
      .where(
        'id IN (SELECT id FROM "auth_refresh_tokens" WHERE "expiresAt" < NOW() LIMIT :limit)',
        { limit },
      )
      .execute();

    return result.affected ?? 0;
  }

  async revokeAllForUser(userId: number, exceptFamilyId?: string): Promise<void> {
    const qb = this.repo
      .createQueryBuilder()
      .update(AuthRefreshToken)
      .set({ revokedAt: new Date() })
      .where('"userId" = :userId AND "revokedAt" IS NULL', { userId });

    if (exceptFamilyId) {
      qb.andWhere('"familyId" != :exceptFamilyId', { exceptFamilyId });
    }

    await this.revokeUntilNoneLive(qb, {
      user: { id: userId },
      ...(exceptFamilyId && { familyId: Not(exceptFamilyId) }),
    });
  }

  async revokeFamily(familyId: string, reuseDetected = false): Promise<void> {
    const qb = this.repo
      .createQueryBuilder()
      .update(AuthRefreshToken)
      .set({
        revokedAt: () => 'COALESCE("revokedAt", NOW())',
        ...(reuseDetected && {
          reuseDetectedAt: () => 'COALESCE("reuseDetectedAt", NOW())',
        }),
      })
      .where('"familyId" = :familyId', { familyId });

    await this.revokeUntilNoneLive(qb, { familyId });
  }

  private async revokeUntilNoneLive(
    revoke: UpdateQueryBuilder<AuthRefreshToken>,
    scope: FindOptionsWhere<AuthRefreshToken>,
  ): Promise<void> {
    do {
      await revoke.execute();
    } while (await this.repo.existsBy({ ...scope, revokedAt: IsNull() }));
  }
}
