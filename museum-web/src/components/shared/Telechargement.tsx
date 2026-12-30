import BetaSignupSection from '@/app/[locale]/BetaSignupSection';
import type { Dictionary, Locale } from '@/lib/i18n';

import AppStoreLink from './AppStoreLink';

interface TelechargementProps {
  dict: Pick<Dictionary, 'download' | 'landing'>;
  locale: Locale;
}

export default function Telechargement({ dict, locale }: TelechargementProps) {
  return (
    <section
      id="telecharger"
      aria-labelledby="telecharger-titre"
      className="scroll-mt-16 border-t border-primary-200 bg-surface-elevated"
    >
      <div className="mx-auto grid max-w-6xl gap-16 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:py-32">
        <div>
          <h2 id="telecharger-titre" className="titre-salle">
            {dict.download.title}
          </h2>
          <p className="mb-8 mt-5 max-w-md text-lg text-text-secondary">{dict.download.subtitle}</p>
          <AppStoreLink locale={locale} />
        </div>
        <BetaSignupSection dict={dict.landing.beta} locale={locale} />
      </div>
    </section>
  );
}
