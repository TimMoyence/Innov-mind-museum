import bcrypt from 'bcrypt';

import { trialEnd, visibleEmail } from '@modules/auth/domain/guest/guest-trial';
import { assertAccountActive } from '@modules/auth/domain/user/account-state';
import { AppError, invalidInput, unauthorized } from '@shared/errors/app.error';
import { BCRYPT_ROUNDS } from '@shared/security/bcrypt';

import { checkLoginRateLimit, recordFailedLogin, clearLoginAttempts } from './login-rate-limiter';
import { SessionIssuerService } from './session-issuer.service';
import { TokenJwtService } from './token-jwt.service';

import type { AuthSessionResponse, SafeUser } from './session-issuer.service';
import type { IRefreshTokenRepository } from '@modules/auth/domain/refresh-token/refresh-token.repository.interface';
import type { UserRole } from '@modules/auth/domain/user/user-role';
import type { User } from '@modules/auth/domain/user/user.entity';
import type { IUserRepository } from '@modules/auth/domain/user/user.repository.interface';
import type { UserJwtPayload } from '@shared/types/auth/user-jwt-payload';

export type { AuthSessionResponse, SafeUser } from './session-issuer.service';

const sanitizeUser = (user: User): SafeUser => {
  return {
    id: user.id,
    email: visibleEmail(user),
    firstname: user.firstname ?? null,
    lastname: user.lastname ?? null,
    role: user.role,
    museumId: user.museumId ?? null,
    onboardingCompleted: user.onboarding_completed,
    ...(user.guestSince && { guest: true }),
  };
};

export class AuthSessionService {
  private readonly tokenJwt: TokenJwtService;
  private readonly sessionIssuer: SessionIssuerService;

  constructor(
    private readonly userRepository: IUserRepository,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
  ) {
    this.tokenJwt = new TokenJwtService();
    this.sessionIssuer = new SessionIssuerService(refreshTokenRepository, this.tokenJwt);
  }

  async findLiveAccount({ id, familyId }: UserJwtPayload): Promise<UserJwtPayload | null> {
    return familyId ? await this.refreshTokenRepository.findLiveAccount(id, familyId) : null;
  }

  async login(email: string, password: string): Promise<AuthSessionResponse> {
    if (!email.trim() || !password) {
      throw invalidInput('email and password are required');
    }

    const normalizedEmail = email.trim().toLowerCase();
    checkLoginRateLimit(normalizedEmail);

    const user = await this.userRepository.getUserByEmail(normalizedEmail);
    if (!user?.password) {
      await bcrypt.hash(password, BCRYPT_ROUNDS);
      return this.refuseLogin(normalizedEmail);
    }
    if (!(await bcrypt.compare(password, user.password))) return this.refuseLogin(normalizedEmail);
    if (!user.email_verified && !user.deletedAt && !user.suspended) {
      return this.refuseLogin(normalizedEmail);
    }

    clearLoginAttempts(normalizedEmail);
    assertAccountActive(user);

    const session = await this.sessionIssuer.issueSession({ user: sanitizeUser(user) });
    this.refreshTokenRepository.deleteExpiredTokens().catch(() => undefined);
    return session;
  }

  private refuseLogin(email: string): never {
    recordFailedLogin(email);
    throw unauthorized('Invalid credentials', 'INVALID_CREDENTIALS');
  }

  async refresh(refreshToken: string): Promise<AuthSessionResponse> {
    const token = refreshToken.trim();
    if (!token) {
      throw invalidInput('refreshToken is required');
    }

    const claims = this.tokenJwt.verifyRefreshToken(token);
    const stored = await this.refreshTokenRepository.findByJti(claims.jti);
    if (!stored) {
      throw unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
    }

    await this.sessionIssuer.assertRefreshTokenUsable(stored, token);

    const user = await this.userRepository.getUserById(Number(claims.sub));
    if (!user) {
      await this.refreshTokenRepository.revokeFamily(stored.familyId);
      throw unauthorized('User not found', 'INVALID_REFRESH_TOKEN');
    }

    assertAccountActive(user, 401);
    if (user.guestSince) {
      const guest = sanitizeUser(user);
      return this.sessionIssuer.sessionOf(guest, stored.familyId, token, stored.expiresAt);
    }

    return await this.sessionIssuer.issueSession({
      user: sanitizeUser(user),
      familyId: stored.familyId,
      rotateFrom: stored,
    });
  }

  async logout(refreshToken: string | undefined, accessFamilyId?: string): Promise<void> {
    const token = refreshToken?.trim();
    if (token) {
      try {
        const claims = this.tokenJwt.verifyRefreshToken(token);
        await this.refreshTokenRepository.revokeFamily(claims.familyId);
      } catch {}
    }
    if (accessFamilyId) await this.refreshTokenRepository.revokeFamily(accessFamilyId);
  }

  async socialLogin(user: User): Promise<AuthSessionResponse> {
    assertAccountActive(user);
    const session = await this.sessionIssuer.issueSession({
      user: sanitizeUser(user),
    });
    this.refreshTokenRepository.deleteExpiredTokens().catch(() => undefined);
    return session;
  }

  async openGuestSession(guest: User, openedAt: Date): Promise<AuthSessionResponse> {
    return await this.sessionIssuer.issueSession({
      user: sanitizeUser(guest),
      expiresAt: trialEnd(openedAt),
    });
  }

  async findGuestId(refreshToken: string): Promise<number | null> {
    const refused = new AppError({
      message: 'Invalid guest session',
      statusCode: 400,
      code: 'INVALID_GUEST_SESSION',
    });
    let jti: string;
    try {
      ({ jti } = this.tokenJwt.verifyRefreshToken(refreshToken.trim(), true));
    } catch {
      throw refused;
    }
    const stored = await this.refreshTokenRepository.findByJti(jti);
    const guest = stored && (await this.userRepository.getUserById(stored.userId));
    if (!guest) return null;
    if (stored.revokedAt || !guest.guestSince) throw refused;
    return guest.id;
  }

  verifyAccessToken(token: string): { id: number; role: UserRole; museumId?: number | null } {
    return this.tokenJwt.verifyAccessToken(token);
  }

  verifyAccessTokenWithClaims(token: string): {
    id: number;
    role: UserRole;
    museumId?: number | null;
    familyId?: string;
  } {
    return this.tokenJwt.verifyAccessTokenWithClaims(token);
  }
}
