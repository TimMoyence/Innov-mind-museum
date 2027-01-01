import crypto from 'node:crypto';

import { unauthorized } from '@shared/errors/app.error';

import type { TokenJwtService } from './token-jwt.service';
import type {
  IRefreshTokenRepository,
  StoredRefreshTokenRow,
} from '@modules/auth/domain/refresh-token/refresh-token.repository.interface';
import type { UserRole } from '@modules/auth/domain/user/user-role';

export interface SafeUser {
  id: number;
  email: string;
  firstname?: string | null;
  lastname?: string | null;
  role: UserRole;
  museumId?: number | null;
  onboardingCompleted: boolean;
  guest?: boolean;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: SafeUser;
}

const secondsUntil = (date: Date): number => Math.round((date.getTime() - Date.now()) / 1000);

export class SessionIssuerService {
  constructor(
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly tokenJwt: TokenJwtService,
  ) {}

  async issueSession(params: {
    user: SafeUser;
    familyId?: string;
    rotateFrom?: StoredRefreshTokenRow;
    expiresAt?: Date;
  }): Promise<AuthSessionResponse> {
    const refreshJti = crypto.randomUUID();
    const familyId = params.familyId ?? crypto.randomUUID();
    const issuedAt = new Date();
    const refreshExpiresAt =
      params.expiresAt ?? new Date(issuedAt.getTime() + this.tokenJwt.refreshTtlSeconds * 1000);

    const refreshToken = this.tokenJwt.signRefreshToken({
      userId: params.user.id,
      jti: refreshJti,
      familyId,
      expiresIn: secondsUntil(refreshExpiresAt),
    });

    const nextTokenRow = {
      userId: params.user.id,
      jti: refreshJti,
      familyId,
      tokenHash: this.tokenJwt.sha256(refreshToken),
      issuedAt,
      expiresAt: refreshExpiresAt,
    };

    const stored = await (params.rotateFrom
      ? this.refreshTokenRepository.rotate({
          currentTokenId: params.rotateFrom.id,
          next: nextTokenRow,
        })
      : this.refreshTokenRepository.insert(nextTokenRow));
    if (stored === null) return await this.refuseReuse(familyId);

    return this.sessionOf(params.user, familyId, refreshToken, refreshExpiresAt);
  }

  sessionOf(
    user: SafeUser,
    familyId: string,
    refreshToken: string,
    refreshExpiresAt: Date,
  ): AuthSessionResponse {
    return {
      accessToken: this.tokenJwt.signAccessToken({
        userId: user.id,
        role: user.role,
        museumId: user.museumId,
        jti: crypto.randomUUID(),
        familyId,
        guest: user.guest,
      }),
      refreshToken,
      expiresIn: this.tokenJwt.accessTtlSeconds,
      refreshExpiresIn: secondsUntil(refreshExpiresAt),
      user,
    };
  }

  private async refuseReuse(familyId: string): Promise<never> {
    await this.refreshTokenRepository.revokeFamily(familyId, true);
    throw unauthorized('Refresh token reuse detected', 'REFRESH_TOKEN_REUSE_DETECTED');
  }

  async assertRefreshTokenUsable(
    stored: StoredRefreshTokenRow,
    providedToken: string,
  ): Promise<void> {
    const providedHash = this.tokenJwt.sha256(providedToken);
    if (
      stored.tokenHash !== providedHash ||
      stored.revokedAt ||
      stored.rotatedAt ||
      stored.reuseDetectedAt
    ) {
      await this.refuseReuse(stored.familyId);
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      await this.refreshTokenRepository.revokeByJti(stored.jti);
      throw unauthorized('Refresh token expired', 'REFRESH_TOKEN_EXPIRED');
    }
  }
}
