import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CookiesPage from '@/app/[locale]/cookies/page';
import SupportPage from '@/app/[locale]/support/page';
import { getPrivacyContent } from '@/lib/privacy-content';

const privacyText = (locale: string) =>
  getPrivacyContent(locale)
    .sections.flatMap(({ paragraphs }) => paragraphs)
    .join('\n');

const pageText = async (page: typeof CookiesPage, locale: string) =>
  render(await page({ params: Promise.resolve({ locale }) })).container.textContent;

describe('SITE-LEGAL-1 · la question libre et la mesure d’audience sont déclarées', () => {
  it.each([
    [
      'fr',
      [
        /questions? posées? depuis (le site|musaium\.com)/i,
        /fournisseur d’IA/,
        /masqu/,
        /n’est pas enregistré/,
        /en cache/,
        /adresse IP/,
        /minuit UTC/,
      ],
    ],
    [
      'en',
      [
        /questions? asked (on|from) (the website|musaium\.com)/i,
        /AI provider/,
        /masked/,
        /not stored/,
        /cache/,
        /IP address/,
        /midnight UTC/,
      ],
    ],
  ])('SITE-LEGAL-1 · confidentialité en %s', (locale, facts) => {
    const text = privacyText(locale);
    for (const fact of facts) expect(text).toMatch(fact);
    expect(text).toMatch(/Plausible/);
    expect(text).not.toMatch(/(pas de|no) Plausible/i);
  });

  it.each([
    ['fr', /Plausible[^.]*sans cookie/, /carnet de visite[^.]*onglet/i, /jamais envoyé/],
    ['en', /Plausible[^.]*without cookies/, /visit notebook[^.]*tab/i, /never sent/],
  ])('SITE-LEGAL-1 · page cookies en %s', async (locale, audience, notebook, neverSent) => {
    const text = await pageText(CookiesPage, locale);
    expect(text).toMatch(audience);
    expect(text).toMatch(notebook);
    expect(text).toMatch(neverSent);
  });

  it.each([
    ['fr', /renouvellement 14 jours/, /\(HttpOnly\)\.14 jours/],
    ['en', /refresh tokens valid for 14 days/, /\(HttpOnly\)\.14 days/],
  ])(
    'SESSION-14J-3 · la durée de session annoncée en %s est de 14 jours',
    async (locale, policy, cookie) => {
      expect(privacyText(locale)).toMatch(policy);
      expect(await pageText(CookiesPage, locale)).toMatch(cookie);
    },
  );

  it('SITE-LEGAL-1 · l’aide ne promet pas que les photos ne partent jamais', async () => {
    expect(await pageText(SupportPage, 'fr')).not.toMatch(/jamais partagées/);
    expect(await pageText(SupportPage, 'en')).not.toMatch(/never shared/);
  });

  it('SITE-LEGAL-1 · le site et le serveur portent le même texte', () => {
    const file = 'legal/privacy-content.canonical.json';
    expect(readFileSync(resolve(process.cwd(), `src/lib/${file}`), 'utf8')).toBe(
      readFileSync(resolve(process.cwd(), `../museum-backend/src/shared/${file}`), 'utf8'),
    );
  });
});
