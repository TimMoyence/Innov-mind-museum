jest.mock('bcrypt', () => ({
  ...jest.requireActual('bcrypt'),
  compare: jest.fn().mockResolvedValue(true),
}));
jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { ChangeEmailUseCase } from '@modules/auth/useCase/email/changeEmail.useCase';
import { ForgotPasswordUseCase } from '@modules/auth/useCase/password/forgotPassword.useCase';
import { RegisterUseCase } from '@modules/auth/useCase/registration/register.useCase';
import { logger } from '@shared/logger/logger';
import { makePassword } from 'tests/helpers/e2e/e2e-auth.helpers';
import { makeUser } from 'tests/helpers/auth/user.fixtures';
import { makeUserRepo } from 'tests/helpers/auth/user-repo.mock';

import type { EmailService } from '@shared/email/email.port';

const SITE = 'https://app.musaium.com';
const holder = makeUser({ email: 'connu@musaium.test', email_verified: true });

const register = (registered: typeof holder | null) => (emailService: EmailService) =>
  new RegisterUseCase(
    makeUserRepo(holder, { registerUser: jest.fn().mockResolvedValue(registered) }),
    emailService,
    SITE,
  ).execute({ email: holder.email, password: makePassword(), dateOfBirth: '1990-06-13' });

const journeys: [string, (emailService: EmailService) => Promise<unknown>][] = [
  ['inscription d’un e-mail neuf', register(holder)],
  ['inscription d’un e-mail connu', register(null)],
  [
    'changement d’e-mail',
    (emailService) =>
      new ChangeEmailUseCase(
        makeUserRepo(holder, { getUserByEmail: jest.fn().mockResolvedValue(null) }),
        emailService,
        SITE,
      ).execute(holder.id, 'neuf@musaium.test', makePassword()),
  ],
  [
    'mot de passe oublié',
    (emailService) =>
      new ForgotPasswordUseCase(makeUserRepo(holder), emailService, SITE).execute(holder.email),
  ],
];

const settled = async (answer: Promise<unknown>): Promise<string> =>
  await Promise.race([
    answer.then(() => 'répond'),
    new Promise<string>((resolve) => {
      setTimeout(resolve, 1000, 'attend l’envoi');
    }),
  ]);

describe('INSCRIPTION-2 · la durée de la réponse ne dit pas si un e-mail part', () => {
  beforeEach(() => jest.mocked(logger.warn).mockClear());

  it.each(journeys)('%s : la réponse n’attend pas l’envoi', async (_name, run) => {
    const sendEmail = jest.fn(() => new Promise<void>(() => undefined));
    expect(await settled(run({ sendEmail }))).toBe('répond');
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it.each(journeys)('%s : un envoi raté est journalisé', async (_name, run) => {
    await run({ sendEmail: jest.fn().mockRejectedValue(new Error('brevo en panne')) });
    await new Promise(setImmediate);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ error: 'brevo en panne' }),
    );
  });
});
