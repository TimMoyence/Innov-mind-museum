import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaView: jest.requireActual<{ View: unknown }>('react-native').View,
}));
jest.mock('@/features/paywall/infrastructure/leadsApi', () => ({
  leadsApi: { submitPaywallInterest: jest.fn() },
}));

const mockAppearance = { isDark: false };
jest.mock('@/shared/ui/ThemeContext', () => ({
  useTheme: () => {
    const themes =
      jest.requireActual<Record<'darkTheme' | 'lightTheme', unknown>>('@/shared/ui/themes');
    const { isDark } = mockAppearance;
    return { isDark, theme: isDark ? themes.darkTheme : themes.lightTheme };
  },
}));

import { openSheet, type SheetName } from '../helpers/sheets.setup';
import { ConsentBanner } from '@/shared/analytics/ConsentBanner';
import { darkTheme, lightTheme, type ThemePalette } from '@/shared/ui/themes';

type Colors = { backgroundColor?: string; color?: string } | undefined;
type Node = ReturnType<typeof screen.getByText>;

const colorsOf = (node: Node): Colors => StyleSheet.flatten(node.props.style as object) as Colors;

const channels = (color: string): number[] => {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color);
  if (hex) return [...hex.slice(1).map((part) => parseInt(part, 16)), 1];
  return (/^rgba?\((.*)\)$/.exec(color)?.[1] ?? '0,0,0,0').split(',').map(Number);
};

const surfaceUnder = (text: string): string | undefined => {
  for (let node: Node | null = screen.getByText(text); node; node = node.parent) {
    const color = colorsOf(node)?.backgroundColor;
    if (typeof node.type === 'string' && color && channels(color)[3] === 1) return color;
  }
  return undefined;
};

const openBanner = async (): Promise<void> => {
  await AsyncStorage.clear();
  render(<ConsentBanner />);
  await screen.findByTestId('analytics-consent-banner');
};
const open = (name: SheetName) => () => {
  openSheet(name);
};

const WINDOWS: [string, () => void | Promise<void>, string, string][] = [
  ['quota', open('quota'), 'paywall.modalTitle', 'paywall.modalBody'],
  [
    "mesure d'audience",
    openBanner,
    'paywall.analyticsConsent.title',
    'paywall.analyticsConsent.description',
  ],
  [
    'biométrie',
    open('biometric'),
    'auth.biometric_setup.title',
    'auth.biometric_setup.description',
  ],
  [
    'carte hors ligne',
    open('offline'),
    'museum.offlinePack.title',
    'museum.offlinePack.description',
  ],
  ['sources', open('sources'), 'Louvre', 'Salle 711'],
];

const THEMES: [string, boolean, ThemePalette][] = [
  ['clair', false, lightTheme],
  ['sombre', true, darkTheme],
];

describe.each(THEMES)('FEN-1 · thème %s', (_theme, isDark, theme) => {
  beforeEach(() => {
    mockAppearance.isDark = isDark;
  });

  it.each(WINDOWS)(
    'FEN-1 · %s suit le thème sur un fond opaque',
    async (_name, show, title, body) => {
      await show();

      const surface = surfaceUnder(title);
      expect(surface && channels(surface).slice(0, 3)).toEqual(
        channels(theme.cardBackground).slice(0, 3),
      );
      expect(surfaceUnder(body)).toBe(surface);
      expect(colorsOf(screen.getByText(title))?.color).toBe(theme.textPrimary);
      expect(colorsOf(screen.getByText(body))?.color).toBe(theme.textSecondary);
    },
  );
});
