import type { Metadata } from 'next';

import Vignettes from '@/components/visite/Vignettes';
import { ARTWORKS } from '@/content/artworks';
import type { Locale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';

const COPY = {
  fr: {
    title: 'Les œuvres',
    metaTitle: 'Œuvres expliquées : questions et réponses',
    description:
      'De La Joconde à La Grande Vague, les questions que l’on se pose devant une œuvre et les réponses de Musaium, avec leurs sources.',
  },
  en: {
    title: 'The works',
    metaTitle: 'Artworks explained: questions and answers',
    description:
      'From the Mona Lisa to The Great Wave, the questions people ask in front of a work and the answers Musaium gave, with their sources.',
  },
};

interface ArtworksPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: ArtworksPageProps): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { metaTitle, description } = COPY[locale];
  return pageMetadata({ locale, path: '/oeuvres', title: metaTitle, description });
}

export default async function ArtworksPage({ params }: ArtworksPageProps) {
  const locale = (await params).locale as Locale;
  const { title, description } = COPY[locale];

  return (
    <div className="mx-auto max-w-[96rem] px-5 pb-28 pt-16 sm:pt-24 lg:px-16">
      <h1 className="titre-rue">{title}</h1>
      <p className="mb-16 mt-6 max-w-2xl text-lg text-text-secondary">{description}</p>
      <Vignettes artworks={ARTWORKS} locale={locale} />
    </div>
  );
}
