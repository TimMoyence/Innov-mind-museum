import type { Metadata } from 'next';

import { defaultLocale, type Dictionary, getDictionary, type Locale, locales } from '@/lib/i18n';

export const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://musaium.com';

export const getAlternates = (locale: string, path: string) => ({
  canonical: `${BASE_URL}/${locale}${path}`,
  languages: {
    ...Object.fromEntries(locales.map((l) => [l, `${BASE_URL}/${l}${path}`])),
    'x-default': `${BASE_URL}/${defaultLocale}${path}`,
  },
});

interface PageMetadata {
  locale: string;
  path: string;
  title: Metadata['title'];
  description: string;
  image?: string;
}

export const pageMetadata = ({
  locale,
  path,
  title,
  description,
  image = '/images/partage.jpg',
}: PageMetadata): Metadata => ({
  title,
  description,
  alternates: getAlternates(locale, path),
  openGraph: {
    locale: locale === 'fr' ? 'fr_FR' : 'en_US',
    alternateLocale: locale === 'fr' ? 'en_US' : 'fr_FR',
    siteName: 'Musaium',
    type: 'website',
    url: `${BASE_URL}/${locale}${path}`,
    images: [{ url: image, width: 1200, height: 630, alt: description }],
  },
  twitter: { card: 'summary_large_image', images: [image] },
});

export const footerPageMetadata =
  (page: keyof Dictionary['footer']['descriptions']) =>
  async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const { locale } = await params;
    const { footer } = await getDictionary(locale as Locale);
    return pageMetadata({
      locale,
      path: `/${page}`,
      title: footer.links[page],
      description: footer.descriptions[page],
    });
  };
