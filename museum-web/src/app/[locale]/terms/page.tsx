import { LegalPage } from '@/components/shared/PageTexte';
import type { Locale } from '@/lib/i18n';
import terms from '@/lib/legal/terms-content.canonical.json';
import { footerPageMetadata } from '@/lib/seo';

export const generateMetadata = footerPageMetadata('terms');

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  return (
    <LegalPage
      locale={locale}
      version={terms.version}
      lastUpdated={terms.lastUpdated}
      {...terms.locales[locale as Locale]}
    />
  );
}
