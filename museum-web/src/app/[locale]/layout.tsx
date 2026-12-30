import type { ReactNode } from 'react';

import Cadre from '@/components/shared/Cadre';
import Footer from '@/components/shared/Footer';
import Header from '@/components/shared/Header';
import { getDictionary, type Locale, locales } from '@/lib/i18n';

interface LocaleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export function generateStaticParams(): { locale: Locale }[] {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const locale = (await params).locale as Locale;
  const dict = await getDictionary(locale);

  return (
    <Cadre
      locale={locale}
      header={
        <>
          <a
            href="#main"
            className="sr-only rounded-md bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100]"
          >
            {dict.a11y.skipToContent}
          </a>
          <Header dict={dict.nav} locale={locale} />
        </>
      }
      footer={<Footer dict={dict.footer} locale={locale} />}
    >
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
    </Cadre>
  );
}
