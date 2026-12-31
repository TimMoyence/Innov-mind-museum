import type { ReactNode } from 'react';

import { formatLongDate, type Locale } from '@/lib/i18n';

interface LegalSection {
  id: string;
  title: string;
  paragraphs: readonly string[];
}

export function LegalSections({ sections }: { sections: readonly LegalSection[] }) {
  return sections.map(({ id, title, paragraphs }) => (
    <section key={id} id={id} className="scroll-mt-24 space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {paragraphs.map((paragraph) => (
        <p key={paragraph} className="leading-relaxed text-text-secondary">
          {paragraph}
        </p>
      ))}
    </section>
  ));
}

export function Tableau({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div
      className="overflow-x-auto rounded-2xl border border-primary-200"
      tabIndex={0}
      role="region"
      aria-label={headers[0]}
    >
      <table className="w-full text-left text-sm">
        <thead className="bg-surface-muted">
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col" className="px-4 py-3 font-semibold">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-primary-200 text-text-secondary">
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, column) => (
                <td key={headers[column]} className="px-4 py-3">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface PageTexteProps {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}

export default function PageTexte({ title, lead, children }: PageTexteProps) {
  return (
    <div className="mx-auto max-w-4xl px-5 pb-28 pt-16 sm:px-8 sm:pt-24">
      <h1 className="titre-salle">{title}</h1>
      {lead ? <div className="mt-5 text-lg text-text-secondary">{lead}</div> : null}
      <div className="mt-14 space-y-10">{children}</div>
    </div>
  );
}

interface LegalPageProps {
  locale: string;
  title: string;
  version: string;
  lastUpdated: string;
  sections: readonly LegalSection[];
}

export function LegalPage({ locale, title, version, lastUpdated, sections }: LegalPageProps) {
  return (
    <PageTexte title={title} lead={`${version} — ${formatLongDate(lastUpdated, locale as Locale)}`}>
      <LegalSections sections={sections} />
    </PageTexte>
  );
}
