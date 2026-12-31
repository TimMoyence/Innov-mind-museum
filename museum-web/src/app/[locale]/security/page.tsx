import PageTexte, { LegalSections } from '@/components/shared/PageTexte';
import { formatLongDate, type Locale } from '@/lib/i18n';
import { getSecurityContent } from '@/lib/security-content';
import { footerPageMetadata } from '@/lib/seo';

const LINKS = {
  'security@musaium.com': 'mailto:security@musaium.com',
  'security.txt': '/.well-known/security.txt',
  'SECURITY.md': 'https://github.com/InnovMind/musaium/blob/main/SECURITY.md',
};

export const generateMetadata = footerPageMetadata('security');

export default async function SecurityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const { title, subtitle, version, lastUpdated, sections } = getSecurityContent(locale as Locale);

  return (
    <PageTexte
      title={title}
      lead={
        <>
          <p>{subtitle}</p>
          <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-base">
            {Object.entries(LINKS).map(([label, href]) => (
              <a key={label} href={href} className="lien">
                {label}
              </a>
            ))}
          </p>
          <p className="mt-5 text-base">
            {version} — {formatLongDate(lastUpdated, locale as Locale)}
          </p>
        </>
      }
    >
      <LegalSections sections={sections} />
    </PageTexte>
  );
}
