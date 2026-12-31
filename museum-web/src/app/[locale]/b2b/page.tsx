import type { Metadata } from 'next';
import Image from 'next/image';

import { getDictionary, type Locale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';

import B2bContactForm from './B2bContactForm';

const PAINTINGS = [
  ['liberty-leading-the-people', '42% 30%'],
  ['arnolfini-portrait', '50% 25%'],
  ['birth-of-venus', '50% 20%'],
  ['night-watch', '45% 50%'],
];

interface B2bPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: B2bPageProps): Promise<Metadata> {
  const { locale } = await params;
  const { landing } = await getDictionary(locale as Locale);
  return pageMetadata({ locale, path: '/b2b', ...landing.b2b.metadata });
}

export default async function B2bPage({ params }: B2bPageProps) {
  const locale = (await params).locale as Locale;
  const { hero, today, next, contact } = (await getDictionary(locale)).landing.b2b;

  return (
    <div className="mx-auto max-w-[96rem] px-5 lg:px-16">
      <div className="relative isolate flex min-h-[86svh] flex-col justify-end pb-16 pt-24">
        <Image
          src="/images/visite/salle.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="salle-fond"
        />
        <h1 className="titre-rue max-w-5xl">{hero.title}</h1>
        <p className="mt-7 max-w-2xl text-xl text-text-secondary">{hero.subtitle}</p>
        <div className="mt-9 flex flex-wrap items-center gap-6">
          <a href="#contact" className="bouton">
            {hero.cta}
          </a>
          <a href={`/${locale}`} className="lien">
            {hero.visit}
          </a>
        </div>
      </div>

      <section aria-labelledby="aujourdhui" className="py-16">
        <h2 id="aujourdhui" className="titre-salle max-w-3xl">
          {today.title}
        </h2>
        <ul className="mt-14 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
          {today.items.map(({ title, text }, index) => {
            const [painting = '', objectPosition] = PAINTINGS[index] ?? [];
            return (
              <li key={title} className="lg:odd:mt-20">
                <Image
                  src={`/images/oeuvres/${painting}.webp`}
                  alt=""
                  width={480}
                  height={600}
                  sizes="(min-width: 1024px) 22vw, (min-width: 640px) 45vw, 92vw"
                  style={{ objectPosition }}
                  className="aspect-[4/5] w-full object-cover"
                />
                <h3 className="mt-5 text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-text-secondary">{text}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="demain" className="grid gap-10 py-24 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 id="demain" className="titre-salle">
            {next.title}
          </h2>
          <p className="mt-6 max-w-md text-lg text-text-secondary">{next.note}</p>
        </div>
        <ul className="divide-y divide-primary-200 border-y border-primary-200 text-xl">
          {next.items.map((item) => (
            <li key={item} className="py-7">
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section
        id="contact"
        aria-labelledby="contact-titre"
        className="grid scroll-mt-20 gap-10 py-24 lg:grid-cols-2 lg:gap-20"
      >
        <div>
          <h2 id="contact-titre" className="titre-salle">
            {contact.title}
          </h2>
          <p className="mt-6 max-w-md text-lg text-text-secondary">{contact.subtitle}</p>
        </div>
        <B2bContactForm dict={contact} locale={locale} />
      </section>
    </div>
  );
}
