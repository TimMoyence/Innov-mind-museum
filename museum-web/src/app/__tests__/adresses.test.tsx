import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

import LocaleLayout from '@/app/[locale]/layout';
import { generateMetadata } from '@/app/[locale]/page';
import type { Locale } from '@/lib/i18n';
import { middleware } from '@/middleware';

const NOT_FOUND = expect.objectContaining({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' }) as Error;

describe('SITE-NAV-2 · adresses hors des pages', () => {
  it.each(['ads.txt', 'security.txt', 'apiculture', 'constructor'])(
    'SITE-NAV-2 · /%s est introuvable, jamais une erreur',
    async (locale) => {
      const params = Promise.resolve({ locale });

      await expect(LocaleLayout({ children: null, params })).rejects.toEqual(NOT_FOUND);
      await expect(
        generateMetadata({ params: params as Promise<{ locale: Locale }> }),
      ).rejects.toEqual(NOT_FOUND);
    },
  );

  it.each(['/js/script.outbound-links.js', '/proxy/api/event'])(
    'SITE-NAV-2 · %s, la mesure d’audience déclarée, n’est jamais redirigé vers une langue',
    (path) => {
      const response = middleware(new NextRequest(`https://musaium.com${path}`));

      expect(response.headers.get('location')).toBeNull();
    },
  );

  it('SITE-NAV-2 · une page sans langue mène encore à la sienne', () => {
    const response = middleware(new NextRequest('https://musaium.com/projets'));

    expect(response.headers.get('location')).toBe('https://musaium.com/fr/projets');
  });
});
