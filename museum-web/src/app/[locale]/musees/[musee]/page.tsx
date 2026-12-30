import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import Vignettes from '@/components/visite/Vignettes';
import { ARTWORKS, MUSEUMS, type MuseumId } from '@/content/artworks';
import type { Locale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';

const COPY = {
  fr: {
    title: (museum: string, city: string) => `${museum} à ${city} : ses œuvres expliquées`,
    description: (museum: string, works: string) =>
      `Au ${museum}, que demander devant les œuvres ? Questions, réponses et sources pour ${works}.`,
    intro: 'Les œuvres à ne pas quitter sans leur avoir posé une question.',
    notice:
      'Musaium n’est pas affilié à ce musée. Vérifiez la présence d’une œuvre avant votre venue.',
    visit: 'Reprendre la visite',
  },
  en: {
    title: (museum: string, city: string) => `${museum}, ${city}: its works explained`,
    description: (museum: string, works: string) =>
      `${museum}: what to ask in front of the works. Questions, answers and sources for ${works}.`,
    intro: 'The works not to leave without asking them a question.',
    notice:
      'Musaium is not affiliated with this museum. Check that a work is on view before you go.',
    visit: 'Back to the visit',
  },
};

interface MuseumPageProps {
  params: Promise<{ locale: string; musee: string }>;
}

const read = async (params: MuseumPageProps['params']) => {
  const { locale, musee } = await params;
  if (!Object.hasOwn(MUSEUMS, musee)) notFound();
  const id = musee as MuseumId;
  return {
    id,
    locale: locale as Locale,
    museum: MUSEUMS[id],
    artworks: ARTWORKS.filter((artwork) => artwork.museum === id),
  };
};

export const generateStaticParams = () => Object.keys(MUSEUMS).map((musee) => ({ musee }));

export async function generateMetadata({ params }: MuseumPageProps): Promise<Metadata> {
  const { id, locale, museum, artworks } = await read(params);
  const copy = COPY[locale];
  const name = museum.name[locale];
  return pageMetadata({
    locale,
    path: `/musees/${id}`,
    title: copy.title(name, museum.city[locale]),
    description: copy.description(name, artworks.map(({ title }) => title[locale]).join(', ')),
    image: `/images/oeuvres/${artworks[0]?.id ?? ''}-partage.jpg`,
  });
}

export default async function MuseumPage({ params }: MuseumPageProps) {
  const { locale, museum, artworks } = await read(params);
  const copy = COPY[locale];

  return (
    <div className="mx-auto max-w-[96rem] px-5 pb-28 pt-16 sm:pt-24 lg:px-16">
      <h1 className="titre-rue">{museum.name[locale]}</h1>
      <p className="mt-5 text-xl text-text-secondary">
        {museum.city[locale]}, {museum.country[locale]}
      </p>
      <p className="mb-16 mt-8 max-w-xl text-lg">{copy.intro}</p>
      <Vignettes artworks={artworks} locale={locale} />
      <p className="max-w-xl text-text-secondary">{copy.notice}</p>
      <Link href={`/${locale}`} className="lien mt-6 inline-block">
        {copy.visit}
      </Link>
    </div>
  );
}
