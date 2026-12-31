import Image from 'next/image';
import Link from 'next/link';
import { type Ref, useState } from 'react';

import { formatLongDate, type Locale } from '@/lib/i18n';

import type { Stop } from './arrets';
import Icone from './Icone';
import { placeOf } from './lieu';
import { Sources, Texte } from './Reponse';
import type { Exchange } from './useConversation';

const COPY = {
  fr: {
    sent: 'Votre photo',
    thinking: 'Musaium réfléchit…',
    more: 'En savoir plus',
    about: (title: string) => ` sur ${title}`,
    sure: 'Élevée',
    recorded: 'Réponse de Musaium, le',
    play: 'Écouter',
    pause: 'Pause',
    copy: 'Copier',
    share: 'Partager',
    similar: 'Œuvres similaires',
    matches: 'Œuvres proches',
    credit: 'Source : Wikimedia Commons',
  },
  en: {
    sent: 'Your picture',
    thinking: 'Musaium is thinking…',
    more: 'Learn more',
    about: (title: string) => ` about ${title}`,
    sure: 'High',
    recorded: 'Musaium’s answer, recorded',
    play: 'Listen',
    pause: 'Pause',
    copy: 'Copy',
    share: 'Share',
    similar: 'Similar artworks',
    matches: 'Similar works',
    credit: 'Source: Wikimedia Commons',
  },
};

interface MessageProps {
  locale: Locale;
  stop: Stop;
  exchange: Exchange;
  playing: boolean;
  onListen: (() => void) | undefined;
  answerRef: Ref<HTMLDivElement> | undefined;
}

const pageOf = (locale: Locale, id: string) => `/${locale}/oeuvres/${id}`;

const Proches = ({ locale, matches }: { locale: Locale; matches: Stop['matches'] }) => {
  const copy = COPY[locale];
  return (
    <>
      <p className="titre-app">{copy.similar}</p>
      <ul aria-label={copy.matches} className="proches">
        {matches.map((match) => (
          <li key={match.id}>
            <Link href={pageOf(locale, match.id)}>
              <Image
                src={`/images/oeuvres/${match.id}.webp`}
                alt=""
                width={440}
                height={280}
                sizes="220px"
              />
              <strong>{match.title}</strong>
              <span>{match.artist}</span>
              <small>{copy.credit}</small>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
};

interface GestesProps extends Pick<MessageProps, 'locale' | 'playing' | 'onListen'> {
  title: string;
  page: string;
  text: string;
}

const Gestes = ({ locale, playing, onListen, title, page, text }: GestesProps) => {
  const copy = COPY[locale];
  const [copied, setCopied] = useState(false);

  const copyText = async (kept: string) => {
    await navigator.clipboard.writeText(kept);
    setCopied(true);
  };

  const share = async () => {
    const url = new URL(page, window.location.href).href;
    if ('share' in navigator) await navigator.share({ title, url });
    else await copyText(url);
  };

  return (
    <div className="gestes">
      {onListen ? (
        <button type="button" aria-label={playing ? copy.pause : copy.play} onClick={onListen}>
          <Icone name={playing ? 'pause' : 'listen'} size={20} />
        </button>
      ) : null}
      <button
        type="button"
        aria-label={copy.copy}
        onClick={() => {
          copyText(text).catch(() => undefined);
        }}
      >
        <Icone name={copied ? 'done' : 'copy'} size={20} />
      </button>
      <button
        type="button"
        aria-label={copy.share}
        onClick={() => {
          share().catch(() => undefined);
        }}
      >
        <Icone name="share" size={20} />
      </button>
    </div>
  );
};

export default function Message({
  locale,
  stop,
  exchange,
  playing,
  onListen,
  answerRef,
}: MessageProps) {
  const copy = COPY[locale];
  const { id, title, artist, matches } = stop;
  const { question, photo, compared, answer } = exchange;
  const page = pageOf(locale, id);

  return (
    <>
      {question ? (
        <div className="bulle">
          <p>{question}</p>
          {photo ? (
            <Image src={`/images/oeuvres/${id}.webp`} alt={copy.sent} width={220} height={220} />
          ) : null}
          <time aria-hidden="true">21:40</time>
        </div>
      ) : null}

      {compared ? (
        <div ref={answerRef} className="reponse">
          <Proches locale={locale} matches={matches} />
        </div>
      ) : null}

      {answer ? (
        <div ref={answerRef} className="reponse">
          <Texte text={answer.text} />
          <Link href={page} className="savoir">
            {copy.more}
            <span className="sr-only">{copy.about(title)}</span>
          </Link>
          <Sources sources={answer.sources} />
          {photo ? (
            <div className="fiche">
              <div>
                <strong>{title}</strong>
                <span>{artist}</span>
                <span>{placeOf(stop)}</span>
              </div>
              <em>{copy.sure}</em>
            </div>
          ) : null}
          <Gestes
            locale={locale}
            playing={playing}
            onListen={onListen}
            title={title}
            page={page}
            text={answer.text}
          />
          {answer.recordedAt ? (
            <p className="date">
              {copy.recorded} {formatLongDate(answer.recordedAt, locale)}
            </p>
          ) : null}
        </div>
      ) : null}

      {answer || compared ? null : (
        <p className="attente">
          <i />
          <i />
          <i />
          {copy.thinking}
        </p>
      )}
    </>
  );
}
