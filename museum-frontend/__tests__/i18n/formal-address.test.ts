import { createInstance, type i18n } from 'i18next';

import de from '@/shared/locales/de/translation.json';
import es from '@/shared/locales/es/translation.json';
import fr from '@/shared/locales/fr/translation.json';

const textsIn = (lng: 'fr' | 'de' | 'es') => {
  const instance: i18n = createInstance();
  void instance.init({
    lng,
    resources: { fr: { translation: fr }, de: { translation: de }, es: { translation: es } },
    initAsync: false,
    interpolation: { escapeValue: false },
  });
  return instance.t as unknown as (key: string, values?: Record<string, string>) => string;
};

describe("FIN-1 · l'app vouvoie en français et en allemand", () => {
  it.each([
    [
      'museum.offlinePack.description',
      'Téléchargez le contenu hors-ligne pour explorer sans connexion.',
    ],
    [
      'onboarding.v2.walkIntent.description',
      "Lancez une balade. Recevez un parcours guidé avec suggestions d'œuvres suivantes.",
    ],
    [
      'error.socialAuth.google_developer_error',
      "Connexion Google indisponible sur cette version. Utilisez l'email ou Apple en attendant.",
    ],
    [
      'consent.manage_subtitle',
      "Décochez chaque catégorie librement. Le scope « Textes OpenAI » est requis pour pouvoir discuter avec l'IA.",
    ],
    ['paywall.error', 'Une erreur est survenue. Réessayez plus tard.'],
    ['paywall.analyticsConsent.title', 'Aidez-nous à améliorer Musaium'],
    ['chat.resumption.a11y_hint', 'Ouvre la conversation précédente'],
  ])('fr %s', (key, expected) => {
    expect(textsIn('fr')(key)).toBe(expected);
  });

  it.each([
    [
      'museum.offlinePack.description',
      'Laden Sie die Offline-Inhalte, um auch ohne Verbindung zu erkunden.',
    ],
    [
      'onboarding.v2.cameraIntent.description',
      'Machen Sie ein Foto. Musaium erkennt, erklärt und kontextualisiert.',
    ],
    [
      'chat.cartelScanner.lookup_template',
      'Erzählen Sie mir mehr über das Werk mit dem Schild-Code: 42',
    ],
    ['paywall.analyticsConsent.title', 'Helfen Sie uns, Musaium zu verbessern'],
  ])('de %s', (key, expected) => {
    expect(textsIn('de')(key, { code: '42' })).toBe(expected);
  });

  it("garde l'espagnol au tutoiement", () => {
    expect(textsIn('es')('museum.offlinePack.description')).toMatch(/^Descarga /);
  });
});
