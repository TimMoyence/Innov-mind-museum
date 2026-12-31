import type { MetadataRoute } from 'next';

import { answersFor } from '@/content/answers';
import { ARTWORKS, MUSEUMS } from '@/content/artworks';
import { getAccessibilityContent } from '@/lib/accessibility-content';
import { locales } from '@/lib/i18n';
import privacy from '@/lib/legal/privacy-content.canonical.json';
import terms from '@/lib/legal/terms-content.canonical.json';
import { getSecurityContent } from '@/lib/security-content';
import { getAlternates } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  return locales.flatMap((locale) => {
    const pages: [path: string, lastModified?: string][] = [
      [''],
      ['/b2b'],
      ['/oeuvres'],
      ...ARTWORKS.map(({ id }): [string, string | undefined] => [
        `/oeuvres/${id}`,
        answersFor(id, locale)
          .map(({ recordedAt }) => recordedAt)
          .sort()
          .at(-1),
      ]),
      ...Object.keys(MUSEUMS).map((id): [string] => [`/musees/${id}`]),
      ['/support'],
      ['/privacy', privacy.lastUpdated],
      ['/terms', terms.lastUpdated],
      ['/cookies'],
      ['/subprocessors', privacy.lastUpdated],
      ['/security', getSecurityContent(locale).lastUpdated],
      ['/accessibility', getAccessibilityContent(locale).lastUpdated],
    ];
    return pages.map(([path, lastModified]) => {
      const { canonical, languages } = getAlternates(locale, path);
      return { url: canonical, lastModified, alternates: { languages } };
    });
  });
}
