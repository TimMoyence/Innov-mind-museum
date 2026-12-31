import type { UserJwtPayload } from '@shared/types/auth/user-jwt-payload';

export interface StoredRefreshTokenRow {
  id: string;
  userId: number;
  jti: string;
  familyId: string;
  tokenHash: string;
  issuedAt: Date;
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
  reuseDetectedAt: Date | null;
  replacedByTokenId: string | null;
  createdAt: Date;
}

export interface InsertRefreshTokenInput {
  userId: number;
  jti: string;
  familyId: string;
  tokenHash: string;
  issuedAt: Date;
  expiresAt: Date;
}

export interface IRefreshTokenRepository {
  findLiveAccount(userId: number, familyId: string): Promise<UserJwtPayload | null>;

  insert(input: InsertRefreshTokenInput): Promise<StoredRefreshTokenRow>;

  findByJti(jti: string): Promise<StoredRefreshTokenRow | null>;

  rotate(params: {
    currentTokenId: string;
    next: InsertRefreshTokenInput;
  }): Promise<StoredRefreshTokenRow | null>;

  revokeByJti(jti: string): Promise<void>;

  deleteExpiredTokens(limit?: number): Promise<number>;

  revokeAllForUser(userId: number, exceptFamilyId?: string): Promise<void>;

  revokeFamily(familyId: string, reuseDetected?: boolean): Promise<void>;
}
