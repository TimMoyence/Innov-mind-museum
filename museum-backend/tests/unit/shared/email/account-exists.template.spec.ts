import { buildAccountExistsEmail } from '@shared/email/templates';

describe('buildAccountExistsEmail', () => {
  const resetUrl = 'https://musaium.com/fr/reset-password?token=abc';

  it.each([
    ['fr', 'Vous avez déjà un compte'],
    ['en', 'You already have an account'],
  ] as const)('en %s, annonce le compte et porte le lien', (locale, heading) => {
    const html = buildAccountExistsEmail({ resetUrl, locale });
    expect(html).toContain(heading);
    expect(html).toContain(resetUrl);
  });
});
