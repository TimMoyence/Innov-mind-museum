import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import AccessibilityPage from '@/app/[locale]/accessibility/page';
import PrivacyPage from '@/app/[locale]/privacy/page';
import SecurityPage from '@/app/[locale]/security/page';
import TermsPage from '@/app/[locale]/terms/page';
import sitemap from '@/app/sitemap';

const ISO = /\d{4}-\d{2}-\d{2}/;
const PAGES = [
  ['confidentialité', PrivacyPage],
  ['conditions', TermsPage],
  ['sécurité', SecurityPage],
  ['accessibilité', AccessibilityPage],
] as const;

describe('SITE-SEO-3 · une date se lit à l’écran et se comprend par un moteur', () => {
  it('SITE-SEO-3 · chaque date du plan du site est une date ISO', () => {
    const dates = sitemap().flatMap(({ lastModified }) => lastModified ?? []);

    expect(dates.length).toBeGreaterThan(0);
    expect(dates.filter((date) => !/^\d{4}-\d{2}-\d{2}/.test(String(date)))).toEqual([]);
  });

  it.each(PAGES)('SITE-SEO-3 · %s : la date est écrite dans la langue', async (_name, Page) => {
    const show = async (locale: string) =>
      render(await Page({ params: Promise.resolve({ locale }) })).container.querySelector(
        'h1 + div',
      )?.textContent;

    const [french, english] = [await show('fr'), await show('en')];

    expect(french).toMatch(/\d{1,2} \p{L}+ \d{4}/u);
    expect(english).toMatch(/\d{1,2} \p{L}+ \d{4}|\p{L}+ \d{1,2}, \d{4}/u);
    expect(`${french ?? ''}${english ?? ''}`).not.toMatch(ISO);
  });
});
