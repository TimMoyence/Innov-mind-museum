import { DEFAULT_EMAIL_LOCALE, type EmailLocale } from '@shared/email/email-locale';
import { buildResetPasswordEmail } from '@shared/email/templates';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { extractEmailDomain } from '@shared/pii/extractEmailDomain';
import { issueEmailToken } from '@shared/security/single-use-email-token';
import { env } from '@src/config/env';

import type { IUserRepository } from '@modules/auth/domain/user/user.repository.interface';
import type { EmailService } from '@shared/email/email.port';

export class ForgotPasswordUseCase {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly emailService?: EmailService,
    private readonly frontendUrl?: string,
  ) {}

  async execute(
    email: string,
    locale: EmailLocale = DEFAULT_EMAIL_LOCALE,
  ): Promise<string | undefined> {
    if (!email) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return;

    const user = await this.userRepository.getUserByEmail(normalizedEmail);
    if (!user) return;

    if (user.deletedAt) {
      logger.warn('forgot_password_soft_deleted_skipped', {
        emailDomain: extractEmailDomain(normalizedEmail),
      });
      return;
    }

    if (!user.email_verified) {
      logger.warn('forgot_password_unverified_skipped', {
        emailDomain: extractEmailDomain(normalizedEmail),
      });
      return;
    }

    const { raw: token, hashed: hashedToken } = issueEmailToken();
    const expires = new Date(Date.now() + 3600000);
    await this.userRepository.setResetToken(normalizedEmail, hashedToken, expires);

    if (this.emailService && this.frontendUrl) {
      const resetLink = `${this.frontendUrl}/${locale}/reset-password?token=${token}`;
      const htmlContent = buildResetPasswordEmail({ resetUrl: resetLink, locale });
      this.emailService
        .sendEmail(normalizedEmail, 'Reset your Musaium password', htmlContent)
        .catch((error: unknown) => {
          logger.warn('forgot_password_email_failed', {
            emailDomain: extractEmailDomain(normalizedEmail),
            error: errorMessage(error),
          });
        });
    } else {
      const level = env.nodeEnv === 'production' ? 'error' : 'warn';
      logger[level]('forgot_password_email_skipped_no_service', {
        emailDomain: extractEmailDomain(normalizedEmail),
        hint: 'Configure BREVO_API_KEY + FRONTEND_URL or a dev mail catcher (MailHog/Mailpit)',
      });
    }

    return token;
  }
}
