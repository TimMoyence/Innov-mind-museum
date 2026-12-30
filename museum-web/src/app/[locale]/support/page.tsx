import PageTexte from '@/components/shared/PageTexte';
import { getDictionary, type Locale } from '@/lib/i18n';
import { footerPageMetadata } from '@/lib/seo';

import ContactForm from './ContactForm';

export const generateMetadata = footerPageMetadata('support');

export default async function SupportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { support } = await getDictionary((await params).locale as Locale);

  return (
    <PageTexte title={support.title} lead={support.subtitle}>
      <div className="divide-y divide-primary-200 border-y border-primary-200">
        {support.faq.map(({ question, answer }) => (
          <details key={question} className="group">
            <summary className="repli justify-between py-5 text-lg font-medium hover:text-primary-300">
              {question}
            </summary>
            <p className="max-w-2xl pb-6 text-text-secondary">{answer}</p>
          </details>
        ))}
      </div>
      <section className="max-w-xl pt-10">
        <h2 className="mb-8 text-2xl font-semibold">{support.contact.title}</h2>
        <ContactForm dict={support.contact} />
      </section>
    </PageTexte>
  );
}
