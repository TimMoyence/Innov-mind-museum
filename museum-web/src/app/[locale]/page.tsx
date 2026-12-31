import type { Metadata } from 'next';

import { APP_STORE_URL } from '@/components/shared/AppStoreLink';
import DonneesStructurees from '@/components/shared/DonneesStructurees';
import Telechargement from '@/components/shared/Telechargement';
import Visite from '@/components/visite/Visite';
import { getDictionary, type Locale, locales } from '@/lib/i18n';
import { BASE_URL, pageMetadata } from '@/lib/seo';

interface HomePageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: HomePageProps): Promise<Metadata> {
  const { locale } = await params;
  const { metadata } = await getDictionary(locale as Locale);
  return pageMetadata({
    locale,
    path: '',
    title: { absolute: metadata.title },
    description: metadata.description,
  });
}

export default async function HomePage({ params }: HomePageProps) {
  const locale = (await params).locale as Locale;
  const dict = await getDictionary(locale);
  const publisher = { '@type': 'Organization', name: 'InnovMind', url: BASE_URL };

  return (
    <>
      <DonneesStructurees
        graph={[
          {
            '@type': 'WebSite',
            name: 'Musaium',
            url: BASE_URL,
            inLanguage: locales,
            publisher: { ...publisher, logo: `${BASE_URL}/images/logo.png` },
          },
          {
            '@type': 'MobileApplication',
            name: 'Musaium',
            description: dict.metadata.description,
            applicationCategory: 'TravelApplication',
            operatingSystem: 'iOS',
            url: `${BASE_URL}/${locale}`,
            installUrl: APP_STORE_URL,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
            author: publisher,
          },
        ]}
      />
      <Visite locale={locale}>
        <Telechargement dict={dict} locale={locale} />
      </Visite>
    </>
  );
}
