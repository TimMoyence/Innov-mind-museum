import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import HomePage from '@/app/[locale]/page';
import B2bPage from '@/app/[locale]/b2b/page';
import SupportPage from '@/app/[locale]/support/page';

vi.stubGlobal(
  'IntersectionObserver',
  class {
    observe() {
      return undefined;
    }
    unobserve() {
      return undefined;
    }
    disconnect() {
      return undefined;
    }
  },
);

type Page = (props: { params: Promise<{ locale: string }> }) => Promise<ReactElement>;

const show = async (page: Page, locale: string) =>
  render(await page({ params: Promise.resolve({ locale }) })).container;

const structuredData = (container: HTMLElement): Record<string, unknown>[] =>
  [...container.querySelectorAll('script[type="application/ld+json"]')].flatMap((script) => {
    const data = JSON.parse(script.textContent) as Record<string, unknown>;
    return (data['@graph'] as Record<string, unknown>[] | undefined) ?? [data];
  });

describe('SITE-VRAI-1 · téléchargement', () => {
  it.each(['fr', 'en'])(
    'SITE-VRAI-1 · en %s, l’iPhone mène à l’App Store, Android à une inscription',
    async (locale) => {
      const container = await show(HomePage, locale);
      const download = container.querySelector<HTMLElement>('#telecharger');
      if (!download) throw new Error('section de téléchargement absente');

      expect(within(download).getByRole('link', { name: /App Store/ })).toHaveAttribute(
        'href',
        'https://apps.apple.com/fr/app/musaium/id6761004268',
      );
      expect(within(download).getByRole('textbox', { name: /mail/i })).toBeInTheDocument();
      expect(within(download).getByText(/Android/)).toBeInTheDocument();
      expect(screen.queryByText(/Google Play/)).not.toBeInTheDocument();
    },
  );

  it('SITE-VRAI-1 · les données structurées annoncent iOS seul, sans note ni avis', async () => {
    const data = structuredData(await show(HomePage, 'fr'));
    const app = data.find((entry) => entry['@type'] === 'MobileApplication');

    expect(app?.operatingSystem).toBe('iOS');
    expect(JSON.stringify(data)).not.toMatch(/Android|aggregateRating|review/i);
  });

  it('SITE-VRAI-1 · aucune page ni llms.txt n’annonce Android, une date passée ou un public inventé', async () => {
    const texts = [readFileSync(resolve(process.cwd(), 'public/llms.txt'), 'utf8')];
    for (const locale of ['fr', 'en']) {
      for (const page of [HomePage, B2bPage, SupportPage]) {
        texts.push((await show(page, locale)).textContent);
      }
    }

    const lies =
      /disponible sur (iOS et )?Android|available on (iOS and )?Android|Android 10|début juin|early June|\d+\s?(000|k|\+)\s?(utilisateurs|users|visiteurs|visitors)/i;
    expect(texts.filter((text) => lies.test(text))).toEqual([]);
    expect(texts[0]).toMatch(/iPhone/);
  });
});
