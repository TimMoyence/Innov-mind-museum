import { render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import * as Updates from 'expo-updates';
import { I18nManager, Platform, Settings, Text } from 'react-native';

import { I18nProvider, useI18n } from '@/shared/i18n/I18nContext';

jest.mock('expo-localization', () => ({ getLocales: jest.fn() }));
jest.mock('expo-updates', () => ({ reloadAsync: jest.fn() }));
jest.mock('react-native/Libraries/Settings/Settings', () => ({ default: { set: jest.fn() } }));

const LanguageShown = () => <Text testID="language">{useI18n().language}</Text>;

const start = async (stored: string | null, phone: string[], isRTL: boolean) => {
  jest.replaceProperty(I18nManager, 'isRTL', isRTL);
  jest.mocked(AsyncStorage.getItem).mockResolvedValue(stored);
  jest
    .mocked(Localization.getLocales)
    .mockReturnValue(
      phone.map((languageCode) => ({ languageCode })) as ReturnType<typeof Localization.getLocales>,
    );
  render(
    <I18nProvider>
      <LanguageShown />
    </I18nProvider>,
  );
  await waitFor(() => {
    expect(Localization.getLocales).toHaveBeenCalled();
  });
};

describe('FIN-5 · au démarrage, la langue de l’app fixe le sens de lecture', () => {
  const wasDev = __DEV__;
  let forceRTL: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(globalThis, { __DEV__: false });
    jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => undefined);
    forceRTL = jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    Object.assign(globalThis, { __DEV__: wasDev });
    jest.restoreAllMocks();
  });

  it.each([
    ['app en français sur un iPhone en arabe', 'fr', ['ar'], 'fr'],
    ['première ouverture, langue hors liste devant l’arabe', null, ['nl', 'ar'], 'en'],
  ])('FIN-5 · %s : de gauche à droite', async (_name, stored, phone, language) => {
    await start(stored, phone, true);

    await waitFor(() => {
      expect(forceRTL).toHaveBeenCalledWith(false);
      expect(Settings.set).toHaveBeenCalledWith({ AppleLanguages: [language] });
      expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
    });
  });

  it('FIN-5 · la langue est enregistrée avant le rechargement', async () => {
    let finishSaving: () => void = () => undefined;
    jest.mocked(AsyncStorage.setItem).mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishSaving = resolve;
      }),
    );
    await start('fr', ['ar'], true);
    await waitFor(() => {
      expect(forceRTL).toHaveBeenCalledWith(false);
    });
    expect(Updates.reloadAsync).not.toHaveBeenCalled();

    finishSaving();

    await waitFor(() => {
      expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
    });
  });

  it('FIN-5 · un enregistrement refusé affiche la langue sans recharger', async () => {
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('stockage plein'));
    await start('fr', ['ar'], true);

    await waitFor(() => {
      expect(screen.getByTestId('language')).toHaveTextContent('fr');
    });
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('FIN-5 · Android sans aucune langue lisible affiche la langue enregistrée', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.replaceProperty(I18nManager, 'isRTL', false);
    jest.mocked(AsyncStorage.getItem).mockResolvedValue('fr');
    jest
      .mocked(Localization.getLocales)
      .mockReturnValue([] as unknown as ReturnType<typeof Localization.getLocales>);
    render(
      <I18nProvider>
        <LanguageShown />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('language')).toHaveTextContent('fr');
    });
  });

  it('FIN-5 · app déjà en arabe sur un iPhone en français : iOS reçoit l’arabe, sans recharger', async () => {
    await start('ar', ['fr'], true);

    await waitFor(() => {
      expect(Settings.set).toHaveBeenCalledWith({ AppleLanguages: ['ar'] });
    });
    expect(screen.getByTestId('language')).toHaveTextContent('ar');
    expect(forceRTL).not.toHaveBeenCalled();
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
  });

  it.each([
    ['ar', ['ar'], true],
    ['fr', ['en'], false],
  ])('FIN-5 · app en %s sur un iPhone en %s : rien à changer', async (stored, phone, isRTL) => {
    await start(stored, phone, isRTL);

    await waitFor(() => {
      expect(screen.getByTestId('language')).toHaveTextContent(stored);
    });
    expect(Settings.set).not.toHaveBeenCalled();
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
  });
});
