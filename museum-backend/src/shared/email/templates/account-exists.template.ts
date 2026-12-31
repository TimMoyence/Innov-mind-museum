import { renderLinkEmail, type LinkEmailCopy } from './link-email';

import type { EmailLocale } from '@shared/email/email-locale';

export interface AccountExistsEmailInput {
  resetUrl: string;
  locale?: EmailLocale;
}

const COPY: Record<EmailLocale, LinkEmailCopy> = {
  fr: {
    heading: 'Vous avez déjà un compte',
    preheader: 'Connectez-vous à Musaium, ou choisissez un nouveau mot de passe.',
    lead: 'Une inscription à Musaium vient d’être demandée avec cet e-mail, qui a déjà un compte. Connectez-vous comme d’habitude, ou choisissez un nouveau mot de passe avec le bouton ci-dessous.',
    expires: 'Ce lien est valable 1 heure pour des raisons de sécurité.',
    ignored:
      'Si vous n’avez pas fait cette demande, vous pouvez ignorer ce message — votre compte n’a pas changé.',
    cta: 'Choisir un nouveau mot de passe',
    footerNote:
      'Vous recevez cet e-mail parce qu’une inscription a été demandée avec cette adresse.',
  },
  en: {
    heading: 'You already have an account',
    preheader: 'Sign in to Musaium, or choose a new password.',
    lead: 'Someone just asked to sign up to Musaium with this email, which already has an account. Sign in as usual, or choose a new password with the button below.',
    expires: 'This link is valid for 1 hour for security reasons.',
    ignored:
      'If you did not request this, you can safely ignore this email — your account has not changed.',
    cta: 'Choose a new password',
    footerNote: 'You are receiving this email because a sign-up was requested with this address.',
  },
};

export function buildAccountExistsEmail(input: AccountExistsEmailInput): string {
  return renderLinkEmail(COPY, input.resetUrl, input.locale);
}
