import '@/__tests__/helpers/test-utils';
import { render, screen } from '@testing-library/react-native';

import { makeQuotaReason } from '../../../helpers/factories';
import { speakAppLanguage } from '../../../helpers/real-i18n';

jest.mock('@/features/paywall/infrastructure/leadsApi', () => ({
  leadsApi: { submitPaywallInterest: jest.fn() },
}));

import { QuotaUpsellModal } from '@/features/paywall/ui/QuotaUpsellModal';

const showLimit = (language: Parameters<typeof speakAppLanguage>[0], limit: number): void => {
  speakAppLanguage(language);
  render(
    <QuotaUpsellModal
      visible
      reason={makeQuotaReason({ limit, resetAt: '2027-01-01T00:00:00.000Z' })}
      onClose={jest.fn()}
    />,
  );
};

describe('VIS-2 · la fenêtre de limite parle de jours de visite', () => {
  it.each([
    ['fr', 'Vous avez utilisé vos 3 jours de visite gratuits ce mois-ci.'],
    ['en', "You've used your 3 free visit days this month."],
    ['de', 'Sie haben Ihre 3 kostenlosen Besuchstage in diesem Monat genutzt.'],
    ['es', 'Has usado tus 3 días de visita gratuitos de este mes.'],
    ['it', 'Hai usato i tuoi 3 giorni di visita gratuiti di questo mese.'],
    ['ja', '今月の無料見学日3日分をすべて使い切りました。'],
    ['zh', '您本月的3个免费参观日已用完。'],
    ['ar', 'لقد استخدمت 3 أيام زيارة مجانية هذا الشهر.'],
  ] as const)('VIS-2 · %s', (language, sentence) => {
    showLimit(language, 3);

    expect(screen.getByText(sentence, { exact: false })).toBeTruthy();
  });

  it('VIS-2 · le nombre vient du refus du serveur', () => {
    showLimit('fr', 5);

    expect(screen.getByText(/vos 5 jours de visite gratuits/)).toBeTruthy();
  });

  it('VIS-2 · une limite d’un jour s’écrit au singulier', () => {
    showLimit('fr', 1);

    expect(screen.getByText(/votre jour de visite gratuit ce mois-ci/)).toBeTruthy();
  });

  it('VIS-2 · la date du prochain jour se lit en toutes lettres, jamais au format ISO', () => {
    showLimit('fr', 3);

    expect(screen.getByText('Réinitialisation le 1 janvier 2027')).toBeTruthy();
    expect(screen.queryByText(/2027-01-01/)).toBeNull();
    expect(screen.queryByText(/conversations incluses/)).toBeNull();
  });
});
