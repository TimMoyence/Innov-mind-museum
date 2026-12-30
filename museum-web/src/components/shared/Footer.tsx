import Link from 'next/link';

import type { Dictionary, Locale } from '@/lib/i18n';

interface FooterProps {
  dict: Dictionary['footer'];
  locale: Locale;
}

export default function Footer({ dict, locale }: FooterProps) {
  return (
    <footer className="relative z-10 border-t border-primary-200 bg-surface">
      <div className="mx-auto flex max-w-[96rem] flex-col gap-8 px-5 py-10 text-sm text-text-secondary lg:flex-row lg:justify-between lg:px-16">
        <div className="space-y-1">
          <p>{dict.copyright.replace('{year}', String(new Date().getFullYear()))}</p>
          <p>{dict.aiNotice}</p>
        </div>
        <nav aria-label={dict.label} className="flex flex-wrap gap-x-6 gap-y-3">
          {Object.entries(dict.links).map(([page, label]) => (
            <Link key={page} href={`/${locale}/${page}`} className="hover:text-text-primary">
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
