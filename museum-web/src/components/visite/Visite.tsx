import type { ReactNode } from 'react';

import type { Locale } from '@/lib/i18n';

import { stopsFor } from './arrets';
import Parcours from './Parcours';

export default function Visite({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <Parcours locale={locale} stops={stopsFor(locale)}>
      {children}
    </Parcours>
  );
}
