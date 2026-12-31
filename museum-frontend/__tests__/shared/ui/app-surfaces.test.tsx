import { render, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';

import { darkTheme, lightTheme, type ThemePalette } from '@/shared/ui/themes';

const mockTheme: { current: ThemePalette | null } = { current: null };

jest.mock('@/shared/ui/ThemeContext', () => ({
  useTheme: () => ({ theme: mockTheme.current }),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    Stack: { Screen: () => null },
    Link: ({ children }: { children: ReactElement }) => children,
    Tabs: Object.assign(
      ({
        screenOptions,
      }: {
        screenOptions: { tabBarStyle: ViewStyle; tabBarBackground?: () => ReactNode };
      }) => <View style={screenOptions.tabBarStyle}>{screenOptions.tabBarBackground?.()}</View>,
      { Screen: () => null },
    ),
  };
});

import TabLayout from '@/app/(tabs)/_layout';
import NotFoundScreen from '@/app/+not-found';

const surfacesOf = (page: ReactElement) => {
  render(page);
  const nodes = screen.root.findAll((node) => typeof node.type === 'string');
  const found = {
    decorations: nodes
      .map((node) => String(node.type))
      .filter((type) => /image|gradient|blur/i.test(type)),
    colors: nodes.map(
      (node) => StyleSheet.flatten(node.props.style as ViewStyle | undefined)?.backgroundColor,
    ),
  };
  screen.unmount();
  return found;
};

describe('the surfaces of the app', () => {
  it('APP-FOND-1 · une page et une carte sont unies dans les deux thèmes', () => {
    for (const theme of [lightTheme, darkTheme]) {
      mockTheme.current = theme;

      const page = surfacesOf(<NotFoundScreen />);
      expect(page.decorations).toEqual([]);
      expect(page.colors[0]).toBe(theme.pageGradient[0]);
      expect(page.colors).toContain(theme.cardBackground);

      const bar = surfacesOf(<TabLayout />);
      expect(bar.decorations).toEqual([]);
      expect(bar.colors[0]).toBe(theme.pageGradient[0]);
    }
  });
});
