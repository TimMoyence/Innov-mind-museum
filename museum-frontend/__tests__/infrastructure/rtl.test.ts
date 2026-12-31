jest.mock('react-native', () => ({
  I18nManager: {
    isRTL: false,
    allowRTL: jest.fn(),
    forceRTL: jest.fn(),
  },
  Platform: { OS: 'ios' },
  Settings: { set: jest.fn() },
}));

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'fr' }] }));

import { isRTLLocale, applyRTLLayout } from '@/shared/i18n/rtl';
import { I18nManager, Settings } from 'react-native';

describe('rtl', () => {
  describe('isRTLLocale', () => {
    it('ar is RTL', () => {
      expect(isRTLLocale('ar')).toBe(true);
    });

    it('ar-SA is RTL (startsWith match)', () => {
      expect(isRTLLocale('ar-SA')).toBe(true);
    });

    it('en is not RTL', () => {
      expect(isRTLLocale('en')).toBe(false);
    });

    it('fr is not RTL', () => {
      expect(isRTLLocale('fr')).toBe(false);
    });

    it('he is not RTL (not in RTL_LOCALES)', () => {
      expect(isRTLLocale('he')).toBe(false);
    });
  });

  describe('applyRTLLayout', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      (I18nManager as unknown as Record<string, boolean>).isRTL = false;
    });

    it('forces RTL for Arabic locale', () => {
      applyRTLLayout('ar');

      expect(I18nManager.allowRTL).toHaveBeenCalledWith(true);
      expect(I18nManager.forceRTL).toHaveBeenCalledWith(true);
    });

    it('disables RTL for English locale when currently RTL', () => {
      (I18nManager as unknown as Record<string, boolean>).isRTL = true;

      applyRTLLayout('en');

      expect(I18nManager.allowRTL).toHaveBeenCalledWith(false);
      expect(I18nManager.forceRTL).toHaveBeenCalledWith(false);
    });

    it.each([
      [false, 'ar'],
      [true, 'en'],
    ])('FIN-2 · iOS reçoit la langue choisie (sens actuel arabe : %s → %s)', (isRTL, locale) => {
      (I18nManager as unknown as Record<string, boolean>).isRTL = isRTL;

      applyRTLLayout(locale);

      expect(Settings.set).toHaveBeenCalledWith({ AppleLanguages: [locale] });
    });

    it('FIN-2 · iOS garde sa langue quand le sens ne change pas', () => {
      applyRTLLayout('en');

      expect(Settings.set).not.toHaveBeenCalled();
    });

    it('does nothing when RTL state already matches', () => {
      (I18nManager as unknown as Record<string, boolean>).isRTL = false;

      applyRTLLayout('en');

      expect(I18nManager.allowRTL).not.toHaveBeenCalled();
      expect(I18nManager.forceRTL).not.toHaveBeenCalled();
    });
  });
});
