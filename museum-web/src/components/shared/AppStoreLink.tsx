import type { Locale } from '@/lib/i18n';

export const APP_STORE_URL = 'https://apps.apple.com/fr/app/musaium/id6761004268';

const LABEL = { fr: 'Télécharger sur l’App Store', en: 'Download on the App Store' };

export default function AppStoreLink({ locale }: { locale: Locale }) {
  return (
    <a href={APP_STORE_URL} className="bouton">
      {LABEL[locale]}
    </a>
  );
}
