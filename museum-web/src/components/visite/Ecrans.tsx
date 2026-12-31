import Image from 'next/image';
import { useEffect, useRef } from 'react';

import type { Locale } from '@/lib/i18n';

import Icone, { type IconName } from './Icone';

const COPY = {
  fr: {
    cancel: 'Annuler',
    attachments: 'Pièces jointes',
    mode: 'PHOTO',
    listening: 'Je vous écoute',
    choices: { camera: 'Photo', gallery: 'Galerie', scan: 'Scanner', compare: 'Comparer' },
  },
  en: {
    cancel: 'Cancel',
    attachments: 'Attachments',
    mode: 'PHOTO',
    listening: 'I’m listening',
    choices: { camera: 'Photo', gallery: 'Gallery', scan: 'Scan', compare: 'Compare' },
  },
};

const BARS = Array.from({ length: 19 }, (_, index) => ({
  key: `barre-${String(index)}`,
  style: {
    animationDelay: `${String(-((index * 0.37) % 1.1))}s`,
    animationDuration: `${String(0.55 + ((index * 7) % 5) * 0.09)}s`,
  },
}));

export const Onde = () => (
  <span className="onde" aria-hidden="true">
    {BARS.map(({ key, style }) => (
      <i key={key} style={style} />
    ))}
  </span>
);

export const Appareil = ({ locale, src }: { locale: Locale; src: string }) => (
  <div className="appareil" aria-hidden="true">
    <div className="visee">
      <Image src={src} alt="" fill sizes="380px" />
      <i />
    </div>
    <p>{COPY[locale].mode}</p>
    <div>
      <span>{COPY[locale].cancel}</span>
      <i />
      <span />
    </div>
  </div>
);

export const Ecoute = ({ locale }: { locale: Locale }) => (
  <div className="ecoute" aria-hidden="true">
    <p>{COPY[locale].listening}</p>
    <Onde />
    <span className="duree" />
    <div>
      <span className="rond">
        <Icone name="close" size={32} />
      </span>
      <span className="rond envoi">
        <Icone name="send" size={42} />
      </span>
    </div>
  </div>
);

type Choice = 'camera' | 'gallery' | 'scan' | 'compare';
const CHOICES: { id: Choice; icon: IconName }[] = [
  { id: 'camera', icon: 'camera' },
  { id: 'gallery', icon: 'gallery' },
  { id: 'scan', icon: 'scan' },
  { id: 'compare', icon: 'compare' },
];

interface PiecesProps {
  locale: Locale;
  available: Choice;
  pressed: boolean;
  summoned: boolean;
  onChoose: () => void;
  onClose: () => void;
}

export const Pieces = ({
  locale,
  available,
  pressed,
  summoned,
  onChoose,
  onClose,
}: PiecesProps) => {
  const tileRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!summoned) return;
    const opener = document.activeElement;
    tileRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [summoned]);

  useEffect(() => {
    const leave = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') onClose();
    };
    document.addEventListener('keydown', leave);
    return () => {
      document.removeEventListener('keydown', leave);
    };
  }, [onClose]);

  return (
    <div className="voile" role="dialog" aria-label={COPY[locale].attachments}>
      <button type="button" aria-label={COPY[locale].cancel} onClick={onClose} />
      <div className="feuille">
        {CHOICES.map(({ id, icon }) => {
          const tile = (
            <>
              <Icone name={icon} size={25} />
              {COPY[locale].choices[id]}
            </>
          );
          return id === available ? (
            <button
              key={id}
              ref={tileRef}
              type="button"
              className={pressed ? 'presse' : undefined}
              onClick={onChoose}
            >
              {tile}
            </button>
          ) : (
            <span key={id} aria-hidden="true">
              {tile}
            </span>
          );
        })}
      </div>
    </div>
  );
};
