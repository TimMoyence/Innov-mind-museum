'use client';

import { getImageProps } from 'next/image';
import { type ReactNode, useRef, useState, useSyncExternalStore } from 'react';

import type { Locale } from '@/lib/i18n';

import Arret from './Arret';
import type { Stop } from './arrets';
import Carnet from './Carnet';
import type { Quota } from './Composeur';
import { visitOrder } from './depart';
import { placeOf } from './lieu';
import { useScene } from './useScene';

const COPY = {
  fr: {
    arrival: (place: string) => `${place}. Il fait nuit, la porte est ouverte.`,
    title: (
      <>
        Que <span className="sm:whitespace-nowrap">regardez-vous ?</span>
      </>
    ),
    pitch:
      'Entrez. Photographiez une œuvre, posez votre question : Musaium répond, ses sources avec.',
    start: 'Commencer la visite',
  },
  en: {
    arrival: (place: string) => `${place}. It is night, the door is open.`,
    title: 'What are you looking at?',
    pitch:
      'Step in. Take a picture of a work, ask your question: Musaium answers, with its sources.',
    start: 'Start the visit',
  },
};

const posterOf = (museum: string, width: number, height: number, sizes: string) =>
  getImageProps({
    src: `/images/visite/${museum}.webp`,
    alt: '',
    width,
    height,
    sizes,
    priority: true,
  }).props;

const subscribe = () => () => undefined;
const readTimeZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;
const noTimeZone = () => undefined;

interface ParcoursProps {
  locale: Locale;
  stops: Stop[];
  children: ReactNode;
}

export default function Parcours({ locale, stops, children }: ParcoursProps) {
  const copy = COPY[locale];
  const root = useRef<HTMLDivElement>(null);
  const timeZone = useSyncExternalStore<string | undefined>(subscribe, readTimeZone, noTimeZone);
  const visit = visitOrder(timeZone, locale).flatMap((id) =>
    stops.filter(({ museum }) => museum.id === id),
  );
  const [first] = visit;
  const [quota, setQuota] = useState<Quota>({ remaining: null, closed: '' });
  const { scene, walking } = useScene(root, first?.museum.id);
  if (!first) return null;
  const narrow = posterOf(`${first.museum.id}-etroit`, 960, 1200, '60vh');

  return (
    <div ref={root} data-visite={scene ? '3d' : 'fixe'} data-marche={walking || undefined}>
      <section aria-labelledby="visite-titre" data-etape className="visite-rue">
        <div className="visite-porte">
          <picture>
            <source media="(max-width: 1023px)" srcSet={narrow.srcSet} sizes={narrow.sizes} />
            <img {...posterOf(first.museum.id, 2400, 1000, '130vh')} alt="" />
          </picture>
        </div>
        <div className="visite-seuil">
          <p className="max-w-sm text-balance text-text-secondary">
            {copy.arrival(placeOf(first))}
          </p>
          <h1 id="visite-titre" className="titre-rue mt-5">
            {copy.title}
          </h1>
          <p className="mt-6 max-w-lg text-lg text-text-secondary sm:text-xl">{copy.pitch}</p>
          <a href={`#${first.id}`} className="bouton mt-8">
            {copy.start}
          </a>
        </div>
      </section>
      {visit.map((stop) => (
        <Arret
          key={stop.id}
          stop={stop}
          locale={locale}
          quota={quota}
          onQuota={({ remaining, closed }) => {
            setQuota((known) => ({ remaining, closed: known.closed || closed }));
          }}
          onFocus={(id, focus) => {
            scene?.focus(id, focus);
          }}
        />
      ))}
      <Carnet locale={locale} stops={visit}>
        {children}
      </Carnet>
    </div>
  );
}
