import { LegalPage } from '@/components/shared/PageTexte';
import { getPrivacyContent } from '@/lib/privacy-content';
import { footerPageMetadata } from '@/lib/seo';

export const generateMetadata = footerPageMetadata('privacy');

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  return <LegalPage locale={locale} {...getPrivacyContent(locale)} />;
}
