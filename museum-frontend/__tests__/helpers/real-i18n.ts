import i18n from '@/shared/i18n/i18n';
import { setErrorTranslate } from '@/shared/lib/errors';

type AppLanguage = 'en' | 'fr' | 'es' | 'de' | 'it' | 'ja' | 'zh' | 'ar';

interface MockedI18n {
  useTranslation: () => unknown;
}

const mocked = jest.requireMock<MockedI18n>('react-i18next');
const keysOnly = mocked.useTranslation;

afterEach(() => {
  mocked.useTranslation = keysOnly;
  setErrorTranslate((_key, options) => options?.defaultValue ?? '');
  void i18n.changeLanguage('en');
});

export const speakAppLanguage = (language: AppLanguage): void => {
  const translation = { t: i18n.getFixedT(language), i18n: { language } };
  mocked.useTranslation = () => translation;
  setErrorTranslate((key, options) => i18n.t(key as 'error.network', options));
  void i18n.changeLanguage(language);
};
