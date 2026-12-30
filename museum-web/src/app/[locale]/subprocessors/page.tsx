import PageTexte, { Tableau } from '@/components/shared/PageTexte';
import { getDictionary, type Locale } from '@/lib/i18n';
import { getSubprocessors } from '@/lib/privacy-content';
import { footerPageMetadata } from '@/lib/seo';

const COPY = {
  en: {
    intro:
      'Musaium relies on the following sub-processors to operate the service. Each transfer outside the European Economic Area (EEA) is governed by appropriate safeguards (SCC, adequacy decision, or equivalent).',
    headers: ['Sub-processor', 'Role', 'Jurisdiction', 'Transfer mechanism', 'Category'],
  },
  fr: {
    intro:
      "Musaium s'appuie sur les sous-traitants suivants pour faire fonctionner le service. Chaque transfert hors de l'Espace économique européen (EEE) est encadré par des garanties appropriées (CCT, décision d'adéquation ou mécanisme équivalent).",
    headers: ['Sous-traitant', 'Rôle', 'Juridiction', 'Mécanisme de transfert', 'Catégorie'],
  },
};

export const generateMetadata = footerPageMetadata('subprocessors');

export default async function SubprocessorsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const locale = (await params).locale as Locale;
  const { footer } = await getDictionary(locale);
  const { intro, headers } = COPY[locale];

  return (
    <PageTexte title={footer.links.subprocessors} lead={intro}>
      <Tableau
        headers={headers}
        rows={getSubprocessors(locale).map(
          ({ name, role, jurisdiction, transferMechanism, category }) => [
            name,
            role,
            jurisdiction,
            transferMechanism,
            category,
          ],
        )}
      />
    </PageTexte>
  );
}
