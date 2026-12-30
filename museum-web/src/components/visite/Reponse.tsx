import type { Answer } from '@/content/answers';
import { formatLongDate, type Locale } from '@/lib/i18n';

import Icone from './Icone';

const COPY = {
  fr: { recorded: 'Réponse de Musaium, le' },
  en: { recorded: 'Musaium’s answer, recorded' },
};

const Italique = ({ text }: { text: string }) =>
  text
    .split(/\*(\S(?:[^*]*\S)?)\*/)
    .map((part, index) => (index % 2 === 1 ? <em key={part}>{part}</em> : part));

export function Texte({ text }: { text: string }) {
  return text.split(/\n+/).map((paragraph) => (
    <p key={paragraph} className="leading-relaxed">
      {paragraph
        .split('**')
        .map((part, index) =>
          index % 2 === 1 ? (
            <strong key={part}>{part}</strong>
          ) : (
            <Italique key={part} text={part} />
          ),
        )}
    </p>
  ));
}

export function Sources({ sources }: { sources: Answer['sources'] }) {
  if (sources.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="repli min-h-11 gap-1.5 text-primary-300">
        <Icone name="sources" size={16} />
        {sources.length === 1 ? '1 source' : `${sources.length} sources`}
      </summary>
      <ul className="space-y-2 pb-2">
        {sources.map(({ title, url }) => (
          <li key={url}>
            <a className="underline underline-offset-4" href={url} rel="noreferrer" target="_blank">
              {title}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function Reponse({ answer, locale }: { answer: Answer; locale: Locale }) {
  return (
    <div className="space-y-3">
      <Texte text={answer.text} />
      <Sources sources={answer.sources} />
      <p className="text-sm text-text-muted">
        {COPY[locale].recorded} {formatLongDate(answer.recordedAt, locale)}
      </p>
    </div>
  );
}
