import { isEmail } from '@musaium/shared';

import { DEFAULT_EMAIL_LOCALE, type EmailLocale } from '@shared/email/email-locale';
import { buildAccountExistsEmail, buildVerifyEmail } from '@shared/email/templates';
import { AppError, invalidInput } from '@shared/errors/app.error';
import { errorMessage } from '@shared/errors/error-message';
import { POLICY_VERSION } from '@shared/legal/policy-version';
import { logger } from '@shared/logger/logger';
import { issueEmailToken } from '@shared/security/single-use-email-token';
import { validateNameField } from '@shared/validation/input';
import { validatePassword } from '@shared/validation/password';
import { assertPasswordNotBreached } from '@shared/validation/password-breach-check';

import type { IUserRepository } from '@modules/auth/domain/user/user.repository.interface';
import type { GrantConsentUseCase } from '@modules/auth/useCase/consent/grantConsent.useCase';
import type { EmailService } from '@shared/email/email.port';

const MINIMUM_AGE_FOR_REGISTRATION = 15;

const calculateAgeYears = (dob: Date, now: Date = new Date()): number => {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
};

export interface RegisterInput {
  email: string;
  password: string;
  firstname?: string;
  lastname?: string;
  locale?: EmailLocale;
  dateOfBirth?: string;
  ip?: string | null;
  requestId?: string | null;
}

export interface RegisterResult {
  email: string;
  userId: number | null;
}

export class RegisterUseCase {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly emailService?: EmailService,
    private readonly frontendUrl?: string,
    private readonly grantConsentUseCase?: GrantConsentUseCase,
  ) {}

  async execute(input: RegisterInput): Promise<RegisterResult> {
    const normalizedEmail = input.email.trim().toLowerCase();

    if (!isEmail(normalizedEmail)) {
      throw invalidInput('Invalid email format');
    }

    this.assertDigitalMajority(input.dateOfBirth);

    const pw = validatePassword(input.password);
    if (!pw.valid) {
      throw invalidInput(pw.reason ?? 'Invalid password');
    }

    let sanitizedFirstname: string | undefined;
    let sanitizedLastname: string | undefined;
    try {
      sanitizedFirstname = validateNameField(input.firstname, 'firstname');
      sanitizedLastname = validateNameField(input.lastname, 'lastname');
    } catch (error) {
      throw invalidInput((error as Error).message);
    }

    await assertPasswordNotBreached(input.password);

    const user = await this.userRepository.registerUser(
      normalizedEmail,
      input.password,
      sanitizedFirstname,
      sanitizedLastname,
      input.dateOfBirth,
    );

    const locale = input.locale ?? DEFAULT_EMAIL_LOCALE;
    if (!user) {
      await this.sendAccountExistsEmail(normalizedEmail, locale);
      return { email: normalizedEmail, userId: null };
    }

    await this.recordTosConsent(user.id, {
      ip: input.ip ?? null,
      requestId: input.requestId ?? null,
    });
    await this.sendVerificationEmail(user.id, normalizedEmail, locale);

    return { email: normalizedEmail, userId: user.id };
  }

  private assertDigitalMajority(dateOfBirth: string | undefined): void {
    if (!dateOfBirth) {
      throw invalidInput('dateOfBirth is required');
    }
    const parsed = new Date(`${dateOfBirth}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) {
      throw invalidInput('Invalid dateOfBirth');
    }
    if (calculateAgeYears(parsed) < MINIMUM_AGE_FOR_REGISTRATION) {
      throw new AppError({
        message:
          'Standalone registration is not available below 15 years; parental consent is required.',
        statusCode: 422,
        code: 'MINOR_PARENTAL_CONSENT_REQUIRED',
      });
    }
  }

  private async recordTosConsent(
    userId: number,
    auditContext?: { ip?: string | null; requestId?: string | null },
  ): Promise<void> {
    if (!this.grantConsentUseCase) return;
    try {
      await this.grantConsentUseCase.execute(
        userId,
        'tos_privacy',
        POLICY_VERSION,
        'registration',
        auditContext,
      );
    } catch (error) {
      logger.error('registration_consent_record_failed', {
        userId,
        policyVersion: POLICY_VERSION,
        error: (error as Error).message,
      });
    }
  }

  private async sendAccountExistsEmail(email: string, locale: EmailLocale): Promise<void> {
    const user = await this.userRepository.getUserByEmail(email);
    if (!user || user.deletedAt) return;
    if (user.reset_token_expires > new Date()) return;

    await this.sendLink(user.id, email, async (baseUrl) => {
      const { raw: token, hashed: hashedToken } = issueEmailToken();
      await this.userRepository.setResetToken(email, hashedToken, new Date(Date.now() + 3600000));
      const resetUrl = `${baseUrl}/${locale}/reset-password?token=${token}`;
      return {
        subject: 'Your Musaium account',
        html: buildAccountExistsEmail({ resetUrl, locale }),
      };
    });
  }

  private async sendVerificationEmail(
    userId: number,
    email: string,
    locale: EmailLocale,
  ): Promise<void> {
    await this.sendLink(userId, email, async (baseUrl) => {
      const { raw: token, hashed: hashedToken } = issueEmailToken();
      const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await this.userRepository.setVerificationToken(userId, hashedToken, expires);
      const verifyUrl = `${baseUrl}/${locale}/verify-email?token=${token}`;
      return {
        subject: 'Verify your Musaium email',
        html: buildVerifyEmail({ verifyUrl, locale }),
      };
    });
  }

  private async sendLink(
    userId: number,
    email: string,
    prepare: (baseUrl: string) => Promise<{ subject: string; html: string }>,
  ): Promise<void> {
    try {
      const { subject, html } = await prepare(this.frontendUrl ?? '');
      if (this.emailService && this.frontendUrl) {
        this.emailService.sendEmail(email, subject, html).catch((error: unknown) => {
          this.logEmailFailure(userId, error);
        });
      } else {
        logger.warn('verification_email_skipped_no_service', {
          userId,
          hint: 'Configure BREVO_API_KEY + FRONTEND_URL or a dev mail catcher (MailHog/Mailpit)',
        });
      }
    } catch (error) {
      this.logEmailFailure(userId, error);
    }
  }

  private logEmailFailure(userId: number, error: unknown): void {
    logger.warn('verification_email_failed', { userId, error: errorMessage(error) });
  }
}
