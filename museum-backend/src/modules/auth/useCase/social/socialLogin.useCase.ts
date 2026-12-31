import { assertAccountActive } from '@modules/auth/domain/user/account-state';
import { AppError, invalidInput } from '@shared/errors/app.error';
import { env } from '@src/config/env';

import type { NonceStore } from '@modules/auth/domain/ports/nonce-store.port';
import type {
  SocialTokenVerifier,
  SocialProvider,
  SocialTokenPayload,
} from '@modules/auth/domain/ports/social-token-verifier.port';
import type { ISocialAccountRepository } from '@modules/auth/domain/social-account/socialAccount.repository.interface';
import type { User } from '@modules/auth/domain/user/user.entity';
import type { IUserRepository } from '@modules/auth/domain/user/user.repository.interface';
import type {
  AuthSessionService,
  AuthSessionResponse,
} from '@modules/auth/useCase/session/authSession.service';

const APPLE_PRIVATE_RELAY_SUFFIX = '@privaterelay.appleid.com';

type ProvenIdentity = Omit<SocialTokenPayload, 'email' | 'emailVerified'> & {
  provider: SocialProvider;
  email?: string;
};

const isApplePrivateRelay = ({ provider, email }: ProvenIdentity): boolean =>
  provider === 'apple' && !!email?.endsWith(APPLE_PRIVATE_RELAY_SUFFIX);

const invalidNonce = (): AppError =>
  new AppError({
    message: 'Invalid or replayed nonce',
    statusCode: 401,
    code: 'INVALID_NONCE',
  });

export class SocialLoginUseCase {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly socialAccountRepository: ISocialAccountRepository,
    private readonly authSessionService: AuthSessionService,
    private readonly socialTokenVerifier: SocialTokenVerifier,
    private readonly nonceStore?: NonceStore,
  ) {}

  private async assertNonce(nonce: string | undefined): Promise<void> {
    if (nonce === undefined) {
      if (env.auth.oidcNonceEnforce) throw invalidNonce();
      return;
    }
    if (!this.nonceStore) {
      throw invalidNonce();
    }
    const consumed = await this.nonceStore.consume(nonce);
    if (!consumed) throw invalidNonce();
  }

  async execute(
    provider: SocialProvider,
    idToken: string,
    nonce?: string,
  ): Promise<AuthSessionResponse> {
    if (!idToken.trim()) {
      throw invalidInput('idToken is required');
    }

    await this.assertNonce(nonce);

    const { email, emailVerified, ...payload } = await this.socialTokenVerifier.verify(
      provider,
      idToken,
      nonce,
    );

    const identity: ProvenIdentity = {
      ...payload,
      provider,
      email: emailVerified ? email?.trim().toLowerCase() : undefined,
    };
    const user =
      (await this.findLinkedUser(identity)) ??
      (await this.linkKnownEmail(identity)) ??
      (await this.createUser(identity));

    return await this.authSessionService.socialLogin(user);
  }

  private async findLinkedUser({ provider, providerUserId }: ProvenIdentity): Promise<User | null> {
    const link = await this.socialAccountRepository.findByProviderAndProviderUserId(
      provider,
      providerUserId,
    );
    if (!link) return null;
    const user = await this.userRepository.getUserById(link.userId);
    if (user) return user;
    throw new AppError({ message: 'User not found', statusCode: 401, code: 'USER_NOT_FOUND' });
  }

  private async linkKnownEmail(identity: ProvenIdentity): Promise<User | null> {
    const { email } = identity;
    if (!email || isApplePrivateRelay(identity)) return null;
    const user = await this.userRepository.getUserByEmail(email);
    if (!user) return null;
    assertAccountActive(user);
    if (!user.email_verified) await this.userRepository.claimUnverifiedAccount(user.id);
    await this.link(user.id, identity);
    return user;
  }

  private async createUser(identity: ProvenIdentity): Promise<User> {
    const { provider, providerUserId, email, firstname, lastname } = identity;
    const isFree = email && !(await this.userRepository.getUserByEmail(email));
    const user = await this.userRepository.registerSocialUser(
      isFree ? email : `${providerUserId}@${provider}.social`,
      firstname,
      lastname,
    );
    await this.link(user.id, identity);
    return user;
  }

  private async link(userId: number, identity: ProvenIdentity): Promise<void> {
    const { provider, providerUserId, email } = identity;
    await this.socialAccountRepository.create({ userId, provider, providerUserId, email });
  }
}
