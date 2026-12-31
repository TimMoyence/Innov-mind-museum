import Image from 'next/image';
import Link from 'next/link';
import { type SyntheticEvent, useRef, useState } from 'react';

import AppStoreLink from '@/components/shared/AppStoreLink';
import { apiPost, errorMessage } from '@/lib/api';
import type { paths } from '@/lib/api/generated/openapi';
import type { Locale } from '@/lib/i18n';

import Icone from './Icone';
import { recordQuestion } from './notebook';

type Route = paths['/api/site/questions']['post'];
type Question = Route['requestBody']['content']['application/json'];
export type Reply = Route['responses'][200]['content']['application/json'];

export interface Quota {
  remaining: number | null;
  closed: string;
}

const MAX_LENGTH = 500;

const COPY = {
  fr: {
    label: 'Votre question',
    send: 'Envoyer',
    attach: 'Ouvrir les pièces jointes',
    notice:
      'Votre question est envoyée à une IA, qui peut se tromper. 3 questions par jour, sans compte.',
    privacy: 'Ce que devient votre question',
    remaining: (count: number) =>
      `Il vous reste ${String(count)} ${count > 1 ? 'questions' : 'question'} aujourd’hui.`,
    retry: 'La réponse n’est pas arrivée. Réessayez, votre texte est toujours là.',
    closed: {
      DAILY_LIMIT_REACHED:
        'Vous avez posé vos 3 questions du jour. Dans l’app, la visite continue.',
      SITE_QUESTIONS_CLOSED:
        'Les questions en direct sont fermées pour le moment. Dans l’app, la visite continue.',
    },
    android: 'M’inscrire pour Android',
  },
  en: {
    label: 'Your question',
    send: 'Send',
    attach: 'Open attachments',
    notice: 'Your question is sent to an AI, which can be wrong. 3 questions a day, no account.',
    privacy: 'What happens to your question',
    remaining: (count: number) =>
      `You have ${String(count)} ${count === 1 ? 'question' : 'questions'} left today.`,
    retry: 'The answer did not arrive. Try again, your text is still here.',
    closed: {
      DAILY_LIMIT_REACHED:
        'You have asked your 3 questions for today. The visit goes on in the app.',
      SITE_QUESTIONS_CLOSED: 'Live questions are closed for now. The visit goes on in the app.',
    },
    android: 'Sign up for Android',
  },
};

interface ComposeurProps {
  locale: Locale;
  artworkId: string;
  typed: string;
  photo: string | undefined;
  quota: Quota;
  onQuota: (quota: Quota) => void;
  onTouch: () => void;
  onAttach: (() => void) | undefined;
  onAsk: (question: string, reply: Promise<Reply>) => Promise<Reply>;
}

const Attache = ({ label, onAttach }: { label: string; onAttach: (() => void) | undefined }) => {
  const icon = <Icone name="add" size={22} />;
  return onAttach ? (
    <button type="button" className="rond" aria-label={label} onClick={onAttach}>
      {icon}
    </button>
  ) : (
    <span aria-hidden="true" className="rond">
      {icon}
    </span>
  );
};

const Mention = ({ locale, remaining }: { locale: Locale; remaining: number | null }) => {
  const copy = COPY[locale];
  return (
    <p className="mention">
      {remaining === null ? copy.notice : copy.remaining(remaining)}{' '}
      <Link href={`/${locale}/privacy`} className="lien">
        {copy.privacy}
      </Link>
    </p>
  );
};

export default function Composeur({
  locale,
  artworkId,
  typed,
  photo,
  quota: { remaining, closed },
  onQuota,
  onTouch,
  onAttach,
  onAsk,
}: ComposeurProps) {
  const copy = COPY[locale];
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');
  const busy = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const text = typed || draft;

  const send = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const question = draft.trim();
    if (!/[\p{L}\p{N}]/u.test(question)) {
      field.current?.focus();
      return;
    }
    busy.current = true;
    setSending(true);
    setFailure('');
    setDraft('');
    try {
      const body = { artwork: artworkId, question, locale, consent: true } as Question;
      const reply = await onAsk(
        question,
        apiPost<Reply>('/api/site/questions', body, { skipAuthRefresh: true }),
      );
      onQuota({ remaining: reply.remaining, closed: '' });
      recordQuestion(artworkId, question);
    } catch (error) {
      setDraft(question);
      const message = errorMessage(error, copy.retry, copy.closed);
      setFailure(message);
      if (Object.values(copy.closed).includes(message)) onQuota({ remaining, closed: message });
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  return (
    <>
      <p role="status" className="avis">
        {failure}
      </p>
      {closed && closed !== failure ? <p className="avis">{closed}</p> : null}
      {closed || remaining === 0 ? (
        <div className="flex flex-wrap items-center gap-4 pb-3">
          <AppStoreLink locale={locale} />
          <Link href={`/${locale}#telecharger`} className="lien">
            {copy.android}
          </Link>
        </div>
      ) : null}
      {closed ? null : (
        <>
          <form
            onSubmit={(event) => {
              void send(event);
            }}
            className="barre"
          >
            {photo ? (
              <Image src={photo} alt="" width={220} height={220} className="vignette" />
            ) : null}
            <Attache label={copy.attach} onAttach={onAttach} />
            <input
              ref={field}
              aria-label={copy.label}
              placeholder={copy.label}
              value={text}
              maxLength={MAX_LENGTH}
              readOnly={sending}
              onFocus={onTouch}
              onChange={(event) => {
                setDraft(event.target.value);
              }}
            />
            <button type="submit" className="rond envoi" aria-label={copy.send} disabled={sending}>
              <Icone name={text || photo ? 'send' : 'mic'} size={22} />
            </button>
          </form>
          <Mention locale={locale} remaining={remaining} />
        </>
      )}
    </>
  );
}
