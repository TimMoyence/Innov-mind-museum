import Image from 'next/image';
import type { ReactNode } from 'react';

import type { Locale } from '@/lib/i18n';

import type { Stop } from './arrets';
import { useNotebook } from './notebook';

const COPY = {
  fr: {
    title: 'Votre carnet de visite',
    filled: 'Ce que vous avez vraiment regardé et demandé ce soir. Dans l’app, il vous suit.',
    empty: 'Il est encore vide. Il se remplit des œuvres devant lesquelles vous vous arrêtez.',
    start: 'Commencer la visite',
  },
  en: {
    title: 'Your visit notebook',
    filled: 'What you really looked at and asked tonight. In the app, it stays with you.',
    empty: 'It is still empty. It fills up with the works you stop in front of.',
    start: 'Start the visit',
  },
};

interface CarnetProps {
  locale: Locale;
  stops: Stop[];
  children: ReactNode;
}

export default function Carnet({ locale, stops, children }: CarnetProps) {
  const copy = COPY[locale];
  const { seen, questions } = useNotebook();
  const pages = seen.flatMap((id) => stops.filter((stop) => stop.id === id));

  return (
    <section id="carnet" aria-labelledby="carnet-titre" data-etape className="visite-carnet">
      <div className="mx-auto max-w-6xl px-3 py-20 sm:px-8 sm:py-28">
        <div className="carnet">
          <h2 id="carnet-titre" className="titre-salle max-w-2xl">
            {copy.title}
          </h2>
          <p className="mt-4 max-w-md text-lg">{pages.length > 0 ? copy.filled : copy.empty}</p>
          {pages.length > 0 ? (
            <ul className="mt-14 columns-1 gap-12 sm:columns-2 lg:columns-3">
              {pages.map(({ id, title, artist, size: [width, height] }) => (
                <li key={id} className="mb-14 break-inside-avoid">
                  <Image
                    src={`/images/oeuvres/${id}.webp`}
                    alt=""
                    width={width}
                    height={height}
                    sizes="(min-width: 640px) 300px, 80vw"
                    className="h-auto w-full"
                  />
                  <strong className="mt-4 block text-lg font-semibold">{title}</strong>
                  <span>{artist}</span>
                  {questions
                    .filter(({ artworkId }) => artworkId === id)
                    .map(({ question }) => (
                      <p key={question} className="carnet-question">
                        {question}
                      </p>
                    ))}
                </li>
              ))}
            </ul>
          ) : (
            <a href={`#${stops[0]?.id ?? ''}`} className="bouton mt-8">
              {copy.start}
            </a>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
