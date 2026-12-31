import '../../helpers/test-utils';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { VisitPosterPreview } from '@/features/chat/ui/VisitPosterPreview';

jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));

describe('VisitPosterPreview', () => {
  const window = Dimensions.get('window');

  afterEach(() => {
    Dimensions.set({ window });
  });

  it.each([
    ['a small phone', 320, 568],
    ['a phone', 375, 812],
    ['a large phone', 402, 874],
    ['a short phone', 393, 601],
    ['a tablet', 1024, 1366],
  ])('keeps the whole poster on screen, in 4:5, on %s', (_case, width, height) => {
    Dimensions.set({ window: { ...window, width, height } });
    render(<VisitPosterPreview posters={[{ title: 'A', askedAt: '2026-12-28T14:00:00.000Z' }]} />);

    const { style } = screen.getByTestId('visit-poster').props as { style: object };
    const poster = StyleSheet.flatten(style) as { width: number; height: number };
    expect(poster.width).toBeLessThan(width);
    expect(poster.height).toBeLessThan(height * 0.6);
    expect(poster.width / poster.height).toBe(4 / 5);
    expect(Number.isInteger(poster.height)).toBe(true);
  });

  it('shades the photo from edge to edge', () => {
    const photo = { url: 'file:///miroir.jpg' };
    render(
      <VisitPosterPreview posters={[{ title: 'A', askedAt: '2026-12-28T14:00:00.000Z', photo }]} />,
    );

    const { style } = screen.getByTestId('visit-poster').props as { style: object };
    const { width, height } = StyleSheet.flatten(style) as { width: number; height: number };
    expect(screen.getByTestId('visit-poster-shade').props).toMatchObject({
      bbWidth: width,
      bbHeight: height,
    });
  });
});
