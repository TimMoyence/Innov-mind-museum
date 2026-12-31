import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import AppStoreLink from '@/components/shared/AppStoreLink';
import DonneesStructurees from '@/components/shared/DonneesStructurees';
import Credit from '@/components/visite/Credit';
import Reponse from '@/components/visite/Reponse';
import { answersFor } from '@/content/answers';
import { type Artwork, ARTWORKS, MUSEUMS } from '@/content/artworks';
import type { Locale } from '@/lib/i18n';
import { BASE_URL, pageMetadata } from '@/lib/seo';

const COPY = {
  fr: {
    description: (work: string) =>
      `${work} : les questions que l’on se pose devant l’œuvre, et les réponses de Musaium avec leurs sources.`,
    levels: { beginner: 'pour débuter', expert: 'pour aller loin' },
    invite: 'Et vous, que lui demanderiez-vous ?',
    pitch: 'Dans l’app, photographiez l’œuvre et posez votre question, à l’écrit ou à la voix.',
    all: 'Toutes les œuvres',
  },
  en: {
    description: (work: string) =>
      `${work}: the questions people ask in front of the work, and the answers Musaium gave, with their sources.`,
    levels: { beginner: 'to start with', expert: 'to go further' },
    invite: 'And you, what would you ask?',
    pitch: 'In the app, take a picture of the work and ask your question, typed or spoken.',
    all: 'All the works',
  },
};

interface ArtworkPageProps {
  params: Promise<{ locale: string; oeuvre: string }>;
}

const read = async (params: ArtworkPageProps['params']) => {
  const { locale, oeuvre } = await params;
  const artwork = ARTWORKS.find(({ id }) => id === oeuvre);
  if (!artwork) notFound();
  return { artwork, locale: locale as Locale };
};

const placeOf = ({ museum }: Artwork, locale: Locale) =>
  typeof museum === 'string' ? MUSEUMS[museum].name[locale] : museum[locale];

export const generateStaticParams = () => ARTWORKS.map(({ id }) => ({ oeuvre: id }));

export async function generateMetadata({ params }: ArtworkPageProps): Promise<Metadata> {
  const { artwork, locale } = await read(params);
  const title = `${artwork.title[locale]}, ${artwork.artist[locale]}`;
  return pageMetadata({
    locale,
    path: `/oeuvres/${artwork.id}`,
    title,
    description: COPY[locale].description(title),
    image: `/images/oeuvres/${artwork.id}-partage.jpg`,
  });
}

export default async function ArtworkPage({ params }: ArtworkPageProps) {
  const { artwork, locale } = await read(params);
  const { id, museum, size } = artwork;
  const copy = COPY[locale];
  const [title, artist, date] = [
    artwork.title[locale],
    artwork.artist[locale],
    artwork.date[locale],
  ];
  const place = placeOf(artwork, locale);

  return (
    <article className="mx-auto max-w-[96rem] px-5 pb-28 pt-8 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(22rem,1fr)] lg:gap-20 lg:px-16 lg:pt-14">
      <DonneesStructurees
        graph={[
          {
            '@type': 'VisualArtwork',
            name: title,
            creator: { '@type': 'Person', name: artist },
            dateCreated: date,
            image: `${BASE_URL}/images/oeuvres/${id}.webp`,
            contentLocation: place,
            url: `${BASE_URL}/${locale}/oeuvres/${id}`,
          },
        ]}
      />
      <figure className="lg:sticky lg:top-24 lg:self-start">
        <Image
          src={`/images/oeuvres/${id}.webp`}
          alt={`${title}, ${artist}`}
          width={size[0]}
          height={size[1]}
          sizes="(min-width: 1024px) 55vw, 92vw"
          priority
          className="mx-auto h-auto w-full"
          style={{ maxWidth: `${String((80 * size[0]) / size[1])}svh` }}
        />
        <figcaption className="mt-4">
          <Credit artwork={artwork} locale={locale} />
        </figcaption>
      </figure>
      <div className="mt-10 lg:mt-0">
        <h1 className="titre-salle">{title}</h1>
        <p className="mt-4 text-lg text-text-secondary">
          {artist}, {date}
          <br />
          {typeof museum === 'string' ? (
            <Link href={`/${locale}/musees/${museum}`} className="lien">
              {place}
            </Link>
          ) : (
            place
          )}
        </p>
        <div className="mt-14 space-y-14">
          {answersFor(id, locale).map((answer) => (
            <section key={answer.recordedAt}>
              <h2 className="mb-4 text-2xl font-semibold tracking-tight">{answer.question}</h2>
              {answer.level ? (
                <p className="mb-3 text-text-secondary">{copy.levels[answer.level]}</p>
              ) : null}
              <Reponse answer={answer} locale={locale} />
            </section>
          ))}
        </div>
        <div className="mt-16 rounded-3xl bg-surface-muted p-7">
          <p className="text-2xl font-semibold tracking-tight">{copy.invite}</p>
          <p className="mb-6 mt-3 text-text-secondary">{copy.pitch}</p>
          <AppStoreLink locale={locale} />
        </div>
        <Link href={`/${locale}/oeuvres`} className="lien mt-10 inline-block">
          {copy.all}
        </Link>
      </div>
    </article>
  );
}
