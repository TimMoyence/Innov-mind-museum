import Image from 'next/image';
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  type Ref,
  useEffect,
  useRef,
  useState,
} from 'react';

import type { Answer } from '@/content/answers';
import type { Locale } from '@/lib/i18n';

import type { Feature, Stop } from './arrets';
import Composeur, { type Quota } from './Composeur';
import { Appareil, Ecoute, Onde, Pieces } from './Ecrans';
import Icone from './Icone';
import { placeOf } from './lieu';
import Message from './Message';
import { recordQuestion, recordSeen } from './notebook';
import Reponse from './Reponse';
import Telephone from './Telephone';
import { type Exchange, type Opening, useConversation } from './useConversation';

const LOOK_MS = 2_000;
const SETTLE_MS = 900;
const PRESS_MS = 450;
const SHEET_MS = 1_100;
const MAX_FOLLOW_UPS = 2;

export interface Focus {
  x: number;
  y: number;
  zoom: number;
}

const DETAILS: Focus[] = [
  { x: 0.87, y: 0.45, zoom: 2.4 },
  { x: 0.42, y: 0.68, zoom: 2.8 },
  { x: 0.13, y: 0.62, zoom: 2.4 },
];

const COPY = {
  fr: {
    invite: {
      photo: 'Un tableau vous arrête ? Prenez-le en photo.',
      level: 'La même question, à votre niveau.',
      compare: 'Quelles œuvres lui ressemblent ?',
      free: 'Demandez ce que vous voulez savoir. Ici, Musaium répond en direct.',
      listen: 'Gardez les yeux sur l’œuvre, écoutez.',
      detail: 'Demandez un détail, on s’en approche.',
    },
    home: 'Que regardez-vous ?',
    photo: 'Photographier',
    compare: 'Comparer',
    levels: { beginner: 'Débutant', expert: 'Expert' },
    level: 'Votre niveau',
    play: 'Écouter la réponse',
    pause: 'Mettre en pause',
  },
  en: {
    invite: {
      photo: 'A painting stops you? Take a picture of it.',
      level: 'The same question, at your level.',
      compare: 'Which works look like it?',
      free: 'Ask whatever you want to know. Here, Musaium answers live.',
      listen: 'Keep your eyes on the work, and listen.',
      detail: 'Ask about a detail, and move closer.',
    },
    home: 'What are you looking at?',
    photo: 'Take a picture',
    compare: 'Compare',
    levels: { beginner: 'Beginner', expert: 'Expert' },
    level: 'Your level',
    play: 'Listen to the answer',
    pause: 'Pause',
  },
};

const FEATURED: Record<Feature, number> = {
  photo: 1,
  level: 2,
  compare: 0,
  free: 0,
  listen: 1,
  detail: 0,
};

const DEMO: Record<Feature, Opening | null> = {
  photo: 'photo',
  level: 'typed',
  compare: 'compare',
  free: null,
  listen: 'voice',
  detail: 'typed',
};

const PIECES: Partial<Record<Feature, 'camera' | 'compare'>> = {
  photo: 'camera',
  compare: 'compare',
};

type Copy = (typeof COPY)[Locale];

const pictureOf = (id: string) => `/images/oeuvres/${id}.webp`;
const buttonOf = (pressed: boolean) => (pressed ? 'bouton-app presse' : 'bouton-app');
const isWaiting = (exchange: Exchange | undefined) =>
  exchange !== undefined && !exchange.answer && !exchange.compared;

const positionOf = (exchange: Exchange | undefined) =>
  `${String(exchange?.id)}-${String(isWaiting(exchange))}`;

interface ToileProps {
  stop: Stop;
  invite: string;
  isAwaited: boolean;
  focus: Focus | undefined;
  isFramed: boolean;
}

const Toile = ({ stop, invite, isAwaited, focus, isFramed }: ToileProps) => {
  const { id, title, artist } = stop;
  const [width, height] = stop.size;
  return (
    <figure className="visite-oeuvre">
      <Image
        src={pictureOf(id)}
        alt={`${title}, ${artist}`}
        width={width}
        height={height}
        loading={isAwaited ? 'eager' : 'lazy'}
        fetchPriority="low"
        sizes={`(min-width: 1024px) 56vw, min(92vw, ${String(Math.round((30 * width) / height))}vh)`}
        style={{
          scale: String(focus?.zoom ?? 1),
          transformOrigin: focus ? `${String(focus.x * 100)}% ${String(focus.y * 100)}%` : 'center',
        }}
      />
      {isFramed ? <span aria-hidden="true" className="viseur" /> : null}
      <figcaption className="invite">
        <span>{placeOf(stop)}</span>
        {invite}
      </figcaption>
    </figure>
  );
};

interface NiveauxProps {
  stop: Stop;
  copy: Copy;
  exchanges: readonly Exchange[];
  onAsk: (answer: Answer) => void;
}

const Niveaux = ({ stop: { id, feature, answers }, copy, exchanges, onAsk }: NiveauxProps) =>
  feature === 'level' ? (
    <fieldset className="niveaux">
      <legend className="sr-only">{copy.level}</legend>
      {answers.flatMap((answer) =>
        answer.level
          ? [
              <label key={answer.level}>
                <input
                  type="radio"
                  name={`${id}-niveau`}
                  checked={exchanges.some(({ level }) => level === answer.level)}
                  onChange={() => {
                    onAsk(answer);
                  }}
                />
                {copy.levels[answer.level]}
              </label>,
            ]
          : [],
      )}
    </fieldset>
  ) : null;

interface SuggestionsProps {
  answers: readonly Answer[];
  onPick: (answer: Answer) => void;
}

const Suggestions = ({ answers, onPick }: SuggestionsProps) =>
  answers.length > 0 ? (
    <ul className="suggestions">
      {answers.map((answer) => (
        <li key={answer.question}>
          <button
            type="button"
            onClick={() => {
              onPick(answer);
            }}
          >
            {answer.question}
            <Icone name="send" size={16} />
          </button>
        </li>
      ))}
    </ul>
  ) : null;

interface BoutonEcouteProps {
  copy: Copy;
  pressed: boolean;
  playing: boolean;
  onListen: (() => void) | undefined;
}

const BoutonEcoute = ({ copy, pressed, playing, onListen }: BoutonEcouteProps) =>
  onListen ? (
    <button type="button" className={buttonOf(pressed)} onClick={onListen}>
      {playing ? <Onde /> : <Icone name="listen" size={18} />}
      {playing ? copy.pause : copy.play}
    </button>
  ) : null;

interface AccueilProps {
  feature: Feature;
  copy: Copy;
  pressed: boolean;
  onChoose: () => void;
  children: ReactNode;
}

const Accueil = ({ feature, copy, pressed, onChoose, children }: AccueilProps) => (
  <div className="accueil">
    <p>{copy.home}</p>
    {feature === 'photo' || feature === 'compare' ? (
      <button type="button" className={buttonOf(pressed && feature === 'photo')} onClick={onChoose}>
        <Icone name={feature === 'photo' ? 'camera' : 'compare'} size={18} />
        {copy[feature]}
      </button>
    ) : null}
    {children}
  </div>
);

interface CaptureProps {
  locale: Locale;
  stage: Opening | null;
  picture: string;
}

const Capture = ({ locale, stage, picture }: CaptureProps) => {
  if (stage === 'photo') return <Appareil locale={locale} src={picture} />;
  return stage === 'voice' ? <Ecoute locale={locale} /> : null;
};

type Sheet = 'shown' | 'summoned' | null;

interface FeuilleProps extends Omit<ComponentProps<typeof Pieces>, 'available' | 'summoned'> {
  sheet: Sheet;
  available: 'camera' | 'compare' | undefined;
}

const Feuille = ({ sheet, available, ...rest }: FeuilleProps) =>
  sheet && available ? (
    <Pieces available={available} summoned={sheet === 'summoned'} {...rest} />
  ) : null;

interface EnregistrementProps {
  ref: Ref<HTMLAudioElement>;
  id: string;
  locale: Locale;
  onSilence: () => void;
}

const Enregistrement = ({ ref, id, locale, onSilence }: EnregistrementProps) => (
  <audio
    ref={ref}
    src={`/images/oeuvres/${id}-${locale}.mp3`}
    preload="none"
    onPause={onSilence}
    onEnded={onSilence}
  >
    <track kind="captions" srcLang={locale} src={`/images/oeuvres/${id}-${locale}.vtt`} />
  </audio>
);

interface ArretProps {
  stop: Stop;
  locale: Locale;
  isAwaited: boolean;
  quota: Quota;
  onQuota: (quota: Quota) => void;
  onFocus: (artworkId: string, focus: Focus | undefined) => void;
}

export default function Arret({ stop, locale, isAwaited, quota, onQuota, onFocus }: ArretProps) {
  const copy = COPY[locale];
  const { id, title, artist, feature, answers } = stop;
  const [width, height] = stop.size;
  const picture = pictureOf(id);
  const talk = useConversation();
  const { exchanges, stage, typed } = talk;
  const [focus, setFocus] = useState<Focus>();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [pressed, setPressed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [present, setPresent] = useState(false);
  const section = useRef<HTMLElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const lastAnswer = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  const last = exchanges.at(-1);
  const isTalking = last !== undefined;
  const isPending = isWaiting(last);
  const position = positionOf(last);
  const followUps = answers
    .filter(
      ({ question, level }, index) =>
        index >= FEATURED[feature] &&
        !level &&
        !exchanges.some((exchange) => exchange.question === question),
    )
    .slice(0, MAX_FOLLOW_UPS);

  const pose = (answer: Answer, opening?: Opening) => {
    audio.current?.pause();
    setPlaying(false);
    setPressed(false);
    if (feature === 'detail') {
      const detail = DETAILS[answers.indexOf(answer)];
      setFocus(detail);
      onFocus(id, detail);
    }
    void talk.ask(answer, opening);
  };

  const ask = (answer: Answer | undefined, opening?: Opening) => {
    if (!answer) return;
    touched.current = true;
    recordQuestion(id, answer.question);
    pose(answer, opening);
  };

  const stay = () => {
    thread.current?.focus({ preventScroll: true });
  };

  const compare = () => {
    setPressed(false);
    setSheet(null);
    void talk.compare();
  };

  const choose = () => {
    touched.current = true;
    recordSeen(id);
    if (feature === 'compare') compare();
    else {
      setSheet(null);
      ask(answers[0], 'photo');
    }
  };

  const silence = () => {
    setPlaying(false);
  };

  const listen = () => {
    if (playing) {
      audio.current?.pause();
      silence();
      return;
    }
    if (!exchanges.some(({ question, answer }) => answer && question === answers[0]?.question))
      ask(answers[0]);
    setPlaying(true);
    audio.current?.play().catch(silence);
  };

  const demonstrate = (): ReturnType<typeof setTimeout> | undefined => {
    const [answer] = answers;
    const opening = DEMO[feature];
    if (touched.current || !opening || !answer) return undefined;
    if (opening === 'compare') setSheet('shown');
    setPressed(true);
    return setTimeout(
      () => {
        if (touched.current) return;
        touched.current = true;
        if (opening === 'compare') compare();
        else pose(answer, opening);
      },
      PRESS_MS + (opening === 'compare' ? SHEET_MS : 0),
    );
  };

  const latest = useRef(demonstrate);
  useEffect(() => {
    latest.current = demonstrate;
  });

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        setPresent(entry?.isIntersecting ?? false);
        if (entry?.isIntersecting)
          timer = setTimeout(() => {
            recordSeen(id);
          }, LOOK_MS);
      },
      { rootMargin: '-50% 0px' },
    );
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [id]);

  useEffect(() => {
    if (!present || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      const visit = section.current?.closest<HTMLElement>('[data-visite]')?.dataset;
      const isFacing = visit?.visite !== '3d' || visit.face !== undefined;
      timer = isFacing ? latest.current() : setTimeout(watch, SETTLE_MS / 3);
    };
    timer = setTimeout(watch, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      setPressed(false);
      setSheet(null);
    };
  }, [present]);

  useEffect(() => {
    const view = thread.current;
    if (!view) return;
    const answer = lastAnswer.current;
    if (!isTalking) view.scrollTop = 0;
    else
      view.scrollTop = answer
        ? view.scrollTop + answer.getBoundingClientRect().top - view.getBoundingClientRect().top
        : view.scrollHeight;
  }, [isTalking, position]);

  const onListen = feature === 'listen' ? listen : undefined;
  const listenButton = (
    <BoutonEcoute copy={copy} pressed={pressed} playing={playing} onListen={onListen} />
  );
  const chips = (
    <Suggestions
      answers={isPending ? [] : followUps}
      onPick={(answer) => {
        ask(answer);
        stay();
      }}
    />
  );

  return (
    <section
      id={id}
      ref={section}
      aria-labelledby={`${id}-titre`}
      data-etape
      data-present={present}
      className="visite-arret"
      style={{ '--proportion': width / height } as CSSProperties}
    >
      <div className="visite-scene">
        <Toile
          stop={stop}
          invite={copy.invite[feature]}
          isAwaited={isAwaited}
          focus={focus}
          isFramed={stage === 'photo'}
        />

        <Telephone
          locale={locale}
          thread={thread}
          name={title}
          title={
            <h2>
              <span id={`${id}-titre`}>{title}</span>
              {'\u00a0— '}
              {artist}
            </h2>
          }
          foot={
            <>
              <Niveaux stop={stop} copy={copy} exchanges={exchanges} onAsk={ask} />
              {isTalking ? listenButton : null}
              <Composeur
                locale={locale}
                artworkId={id}
                typed={typed}
                photo={stage === 'typed' && feature === 'photo' ? picture : undefined}
                quota={quota}
                onQuota={onQuota}
                onTouch={() => {
                  if (!touched.current || stage) talk.settle();
                  setSheet(null);
                  touched.current = true;
                }}
                onAttach={
                  PIECES[feature]
                    ? () => {
                        touched.current = true;
                        setSheet('summoned');
                      }
                    : undefined
                }
                onAsk={talk.converse}
              />
            </>
          }
          cover={
            <>
              <Capture locale={locale} stage={stage} picture={picture} />
              <Feuille
                locale={locale}
                sheet={sheet}
                available={PIECES[feature]}
                pressed={pressed}
                onChoose={choose}
                onClose={() => {
                  touched.current = true;
                  setSheet(null);
                }}
              />
            </>
          }
        >
          {isTalking ? null : (
            <Accueil
              feature={feature}
              copy={copy}
              pressed={pressed}
              onChoose={() => {
                choose();
                stay();
              }}
            >
              {listenButton}
              {chips}
            </Accueil>
          )}

          <div aria-live="polite" className="echanges">
            {exchanges.map((exchange) => (
              <Message
                key={exchange.id}
                locale={locale}
                stop={stop}
                exchange={exchange}
                playing={playing}
                onListen={exchange.question === answers[0]?.question ? onListen : undefined}
                answerRef={exchange === last ? lastAnswer : undefined}
              />
            ))}
          </div>
          {isTalking ? chips : null}

          {onListen ? (
            <Enregistrement ref={audio} id={id} locale={locale} onSilence={silence} />
          ) : null}

          <noscript>
            {answers.map((kept) => (
              <article key={kept.recordedAt}>
                <h3>{kept.question}</h3>
                <Reponse answer={kept} locale={locale} />
              </article>
            ))}
          </noscript>
        </Telephone>
      </div>
    </section>
  );
}
