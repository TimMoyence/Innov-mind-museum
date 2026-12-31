import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import '../helpers/test-utils';
import { speakAppLanguage } from '../helpers/real-i18n';

interface TabOptions {
  title?: string;
  href?: null;
}
interface BarOptions {
  tabBarHideOnKeyboard?: boolean;
  tabBarBackground?: unknown;
  tabBarStyle?: StyleProp<ViewStyle>;
  tabBarVisibilityAnimationConfig?: object;
}

import TabLayout from '@/app/(tabs)/_layout';
import TabsIndex from '@/app/(tabs)/index';

const tabs: { name: string; options?: TabOptions }[] = [];
let bar: { screenOptions?: BarOptions } = {};
const Tabs = ({ children, ...given }: { children: ReactNode }) => {
  bar = given;
  return children;
};
const Tab = (tab: (typeof tabs)[number]) => {
  tabs.push(tab);
  return null;
};
const Redirect = ({ href }: { href: string }) => <Text testID="redirect">{href}</Text>;
Object.assign(jest.requireMock<object>('expo-router'), {
  Tabs: Object.assign(Tabs, { Screen: Tab }),
  Redirect,
});

describe('APP-ONGLETS-1 · Musaium, Musées, Carnet, dans cet ordre', () => {
  beforeEach(() => {
    tabs.length = 0;
    speakAppLanguage('fr');
  });

  it('shows the three tabs in order, and no other', () => {
    render(<TabLayout />);
    const shown = tabs.filter(({ options }) => options?.href !== null);

    expect(shown.map(({ options }) => options?.title)).toEqual(['Musaium', 'Musées', 'Carnet']);
    expect(shown[0]?.name).toBe('home');
  });

  it('has a plain bar that leaves with the keyboard open', () => {
    render(<TabLayout />);

    expect(bar.screenOptions?.tabBarHideOnKeyboard).toBe(true);
    expect(bar.screenOptions?.tabBarBackground).toBeUndefined();
  });

  it('opens on Musaium when no tab is named', () => {
    render(<TabsIndex />);

    expect(screen.getByTestId('redirect')).toHaveTextContent('/(tabs)/home');
  });
});

describe('APP-ONGLETS-2 · rien ne passe sous la barre', () => {
  it('comes back at once when the keyboard closes', () => {
    render(<TabLayout />);

    expect(bar.screenOptions?.tabBarVisibilityAnimationConfig).toMatchObject({
      show: { config: { duration: 0 } },
    });
  });

  it('takes its own room at the bottom of the screen', () => {
    render(<TabLayout />);
    const style = StyleSheet.flatten(bar.screenOptions?.tabBarStyle);

    expect(style.position).toBeUndefined();
    expect(style.height).toBeUndefined();
    expect(style.marginBottom).toBeUndefined();
  });
});
