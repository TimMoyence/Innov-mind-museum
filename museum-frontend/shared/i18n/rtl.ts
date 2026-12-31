import { getLocales } from 'expo-localization';
import { I18nManager, Platform, Settings } from 'react-native';

export const RTL_LOCALES = ['ar'] as const;

export function isRTLLocale(locale: string): boolean {
  return RTL_LOCALES.some((rtl) => locale.startsWith(rtl));
}

export function applyRTLLayout(locale: string): boolean {
  const shouldBeRTL = isRTLLocale(locale);
  const isLayoutChanged = I18nManager.isRTL !== shouldBeRTL;
  if (Platform.OS === 'ios') {
    const isSystemRTL = isRTLLocale(getLocales()[0].languageCode ?? locale);
    if (isLayoutChanged || isSystemRTL !== shouldBeRTL) Settings.set({ AppleLanguages: [locale] });
  }
  if (isLayoutChanged) {
    I18nManager.allowRTL(shouldBeRTL);
    I18nManager.forceRTL(shouldBeRTL);
  }
  return isLayoutChanged;
}
