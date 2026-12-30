import type { ReactNode, Ref } from 'react';

import type { Locale } from '@/lib/i18n';

import Icone from './Icone';

const COPY = {
  fr: { thread: 'Conversation', assistant: 'Assistant IA' },
  en: { thread: 'Conversation thread', assistant: 'AI assistant' },
};

interface TelephoneProps {
  locale: Locale;
  name: string;
  title: ReactNode;
  foot: ReactNode;
  cover: ReactNode;
  thread: Ref<HTMLDivElement>;
  children: ReactNode;
}

export default function Telephone({
  locale,
  name,
  title,
  foot,
  cover,
  thread,
  children,
}: TelephoneProps) {
  const copy = COPY[locale];
  return (
    <div className="telephone">
      <div className="ecran">
        <div className="etat" aria-hidden="true">
          <span>21:40</span>
          <span className="ilot" />
          <svg viewBox="0 0 62 14" fill="currentColor">
            <path d="M0 9h3v4H0zM5 6.5h3V13H5zM10 4h3v9h-3zM15 1h3v12h-3zM31 3.2c2.3 0 4.400.9 6 2.400l-1.300 1.400A6.800 6.800 0 0 0 31 5.200c-1.800 0-3.500.7-4.700 1.800L25 5.600a8.700 8.700 0 0 1 6-2.400zm0 4c1.200 0 2.300.5 3.100 1.200L31 11.800l-3.100-3.400c.8-.7 1.900-1.200 3.100-1.200z" />
            <rect x="43" y="2" width="16" height="10" rx="3" fillOpacity=".4" />
            <rect x="44.500" y="3.500" width="11" height="7" rx="1.800" />
            <rect x="60" y="5" width="1.500" height="4" rx=".7" fillOpacity=".5" />
          </svg>
        </div>
        <div className="tete">
          <span aria-hidden="true" className="rond">
            <Icone name="back" size={22} />
          </span>
          <div>
            {title}
            <p>{copy.assistant}</p>
          </div>
          <span aria-hidden="true" className="rond">
            <Icone name="more" size={22} />
          </span>
        </div>
        <div
          ref={thread}
          className="fil"
          role="region"
          aria-label={`${copy.thread} : ${name}`}
          tabIndex={0}
        >
          {children}
        </div>
        <div className="pied">{foot}</div>
        {cover}
      </div>
    </div>
  );
}
