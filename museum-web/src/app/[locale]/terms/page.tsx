import PageTexte, { LegalSections } from '@/components/shared/PageTexte';
import { formatLongDate, type Locale } from '@/lib/i18n';
import terms from '@/lib/legal/terms-content.canonical.json';
import { footerPageMetadata } from '@/lib/seo';

export const generateMetadata = footerPageMetadata('terms');

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const content = terms.locales[locale as Locale];

  return (
    <PageTexte
      title={content.title}
      lead={`${terms.version} — ${formatLongDate(terms.lastUpdated, locale as Locale)}`}
    >
      <LegalSections sections={content.sections} />
    </PageTexte>
  );
}
