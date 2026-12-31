import '../helpers/test-utils';
import { screen } from '@testing-library/react-native';

import { speakAppLanguage } from '../helpers/real-i18n';
import { openSheet } from '../helpers/sheets.setup';

const FRENCH = /Activer|Plus tard|Connectez-vous/;

describe("FEN-2 · langue de l'activation biométrique", () => {
  it('FEN-2 · en anglais, tout est en anglais', () => {
    speakAppLanguage('en');
    openSheet('biometric');

    expect(screen.getByText('Enable Face ID?')).toBeTruthy();
    expect(screen.getByText('Sign in faster next time.')).toBeTruthy();
    expect(screen.getByText('Later')).toBeTruthy();
    expect(screen.queryAllByText(FRENCH).length).toBe(0);
  });

  it('FEN-2 · une traduction absente ne laisse jamais un texte français écrit dans le code', () => {
    const t = (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key;
    jest
      .spyOn(jest.requireMock<{ useTranslation: () => unknown }>('react-i18next'), 'useTranslation')
      .mockReturnValue({ t, i18n: { language: 'en' } });
    openSheet('biometric');

    expect(screen.getByTestId('biometric-setup-skip')).toBeTruthy();
    expect(screen.queryAllByText(FRENCH).length).toBe(0);
  });
});
