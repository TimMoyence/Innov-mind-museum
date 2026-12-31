import { LegalPage } from '@/components/shared/PageTexte';
import { getAccessibilityContent } from '@/lib/accessibility-content';
import { footerPageMetadata } from '@/lib/seo';

export const generateMetadata = footerPageMetadata('accessibility');

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  return <LegalPage locale={locale} {...getAccessibilityContent(locale)} />;
}
