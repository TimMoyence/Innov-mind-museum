import { render, screen } from '@testing-library/react-native';

import i18n from '@/shared/i18n/i18n';
import { ErrorState } from '@/shared/ui/ErrorState';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));

describe('CHAT-ERREUR-1 · un avis d’erreur parle la langue de l’app', () => {
  it.each([
    ['fr', 'Réessayer', 'Ignorer'],
    ['de', 'Erneut versuchen', 'Verwerfen'],
    ['en', 'Retry', 'Dismiss'],
  ])('CHAT-ERREUR-1 · en %s : « %s » et « %s »', async (language, retry, dismiss) => {
    await i18n.changeLanguage(language);
    render(<ErrorState title="Oups" onRetry={jest.fn()} onDismiss={jest.fn()} />);

    expect(screen.getByText(retry)).toBeTruthy();
    expect(screen.getByText(dismiss)).toBeTruthy();
  });
});
