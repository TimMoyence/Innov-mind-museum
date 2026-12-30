import PageTexte, { Tableau } from '@/components/shared/PageTexte';
import { getDictionary, type Locale } from '@/lib/i18n';
import { footerPageMetadata } from '@/lib/seo';

const COPY = {
  en: {
    lead: 'Visiting musaium.com sets no cookie. That is why no banner asks for your consent.',
    audience:
      'The audience is measured with Plausible, without cookies or advertising identifiers: it counts pages viewed and clicks to other sites, without following you from one site to another.',
    notebook:
      'The visit notebook and the last work you stood at stay in the memory of your tab and disappear when you close it. They are never sent to our servers.',
    admin:
      'The cookies below only concern the people who sign in to the administration area. They are strictly necessary for signing in (ePrivacy Directive, Article 5(3)).',
    headers: ['Cookie name', 'Purpose', 'Duration'],
    rows: [
      [
        'access_token',
        'Signed-in session, unreadable by the page (HttpOnly).',
        '15 minutes, renewed',
      ],
      ['refresh_token', 'Renews the session, unreadable by the page (HttpOnly).', '30 days'],
      [
        'csrf_token',
        'Protects administration changes against forged requests.',
        'Same as the session',
      ],
      ['admin-authz', 'Tells the website to show the administration area.', '8 hours'],
    ],
    contact:
      'Questions about cookies? Contact contact@musaium.com. We will respond within 30 days.',
  },
  fr: {
    lead: 'Visiter musaium.com ne dépose aucun cookie. C’est pourquoi aucune bannière ne demande votre accord.',
    audience:
      'L’audience est mesurée avec Plausible, sans cookie ni identifiant publicitaire : il compte les pages vues et les clics vers d’autres sites, sans vous suivre de l’un à l’autre.',
    notebook:
      'Le carnet de visite et la dernière œuvre où vous étiez restent dans la mémoire de votre onglet et disparaissent quand vous le fermez. Ils ne sont jamais envoyés à nos serveurs.',
    admin:
      'Les cookies ci-dessous ne concernent que les personnes qui se connectent à l’administration. Ils sont strictement nécessaires à cette connexion (directive ePrivacy, article 5(3)).',
    headers: ['Nom du cookie', 'Finalité', 'Durée'],
    rows: [
      [
        'access_token',
        'Session ouverte, illisible par la page (HttpOnly).',
        '15 minutes, renouvelées',
      ],
      ['refresh_token', 'Renouvelle la session, illisible par la page (HttpOnly).', '30 jours'],
      [
        'csrf_token',
        'Protège les modifications de l’administration contre les requêtes falsifiées.',
        'Celle de la session',
      ],
      ['admin-authz', 'Indique au site d’afficher l’administration.', '8 heures'],
    ],
    contact:
      'Questions sur les cookies ? Contactez contact@musaium.com. Nous répondons sous 30 jours.',
  },
};

export const generateMetadata = footerPageMetadata('cookies');

export default async function CookiesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const { footer } = await getDictionary(locale);
  const { lead, audience, notebook, admin, headers, rows, contact } = COPY[locale];

  return (
    <PageTexte title={footer.links.cookies} lead={lead}>
      <p>{audience}</p>
      <p>{notebook}</p>
      <p>{admin}</p>
      <Tableau headers={headers} rows={rows} />
      <p className="text-text-secondary">{contact}</p>
    </PageTexte>
  );
}
