import '../helpers/test-utils';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { ConsentBanner } from '@/shared/analytics/ConsentBanner';

describe('APP-4 · the audience question stays above the system bar of the phone', () => {
  it.each([
    ['an iPhone', 34, 42],
    ['an Android phone with three buttons', 48, 56],
    ['an Android tablet', 60, 68],
    ['a phone with a button', 0, 24],
  ])('keeps its answers visible on %s', async (_name, bottom, expected) => {
    jest.requireMock<Record<string, unknown>>('react-native-safe-area-context').useSafeAreaInsets =
      () => ({ top: 0, bottom, left: 0, right: 0 });
    render(<ConsentBanner />);

    const banner = await screen.findByTestId('analytics-consent-banner');
    expect(StyleSheet.flatten(banner.props.style).bottom).toBe(expected);
  });
});
