import PageTexte, { LegalSections } from '@/components/shared/PageTexte';
import { getPrivacyContent } from '@/lib/privacy-content';
import { formatLongDate, type Locale } from '@/lib/i18n';
import { footerPageMetadata } from '@/lib/seo';

export const generateMetadata = footerPageMetadata('privacy');

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const content = getPrivacyContent(locale);

  return (
    <PageTexte
      title={content.title}
      lead={`${content.version} — ${formatLongDate(content.lastUpdated, locale as Locale)}`}
    >
      <LegalSections sections={content.sections} />
    </PageTexte>
  );
}
