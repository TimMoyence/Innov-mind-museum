import type { ReactNode } from 'react';

interface SectionProps {
  id: string;
  title: string;
  className?: string;
  children: ReactNode;
}

export function Section({ id, title, className = '', children }: SectionProps) {
  return (
    <section
      aria-labelledby={`section-${id}`}
      className={`${className} rounded-xl border border-primary-100 bg-white p-4 sm:p-6`}
    >
      <h2 id={`section-${id}`} className="text-lg font-semibold text-text-primary">
        {title}
      </h2>
      {children}
    </section>
  );
}
