import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { RouterTestHost, type RouterHandle } from './test-harness';
import type { BottomSheetRouteId } from '@/features/chat/ui/bottom-sheet-router/routes';
import { SourceCitation } from '@/features/chat/ui/SourceCitation';
import { darkTheme, lightTheme } from '@/shared/ui/themes';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/shared/ui/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

const mockAppearance = { isDark: false };
jest.mock('@/shared/ui/ThemeContext', () => ({
  useTheme: () => {
    const themes =
      jest.requireActual<Record<'darkTheme' | 'lightTheme', unknown>>('@/shared/ui/themes');
    const { isDark } = mockAppearance;
    return { isDark, theme: isDark ? themes.darkTheme : themes.lightTheme };
  },
}));

const noop = () => undefined;

const SHEETS: [BottomSheetRouteId, object, string][] = [
  [
    'summary',
    {
      summary: {
        museumName: 'Louvre',
        artworks: [],
        posters: [],
        roomsVisited: [],
        duration: { startedAt: '', endedAt: '', minutes: 3 },
        messageCount: 2,
        expertiseLevel: null,
      },
    },
    'Louvre',
  ],
  [
    'attachment-picker',
    { onTakePicture: noop, onPickImage: noop, onOpenScanner: noop, onCompareImage: noop },
    'chat.attachmentPicker.camera',
  ],
  ['context-menu', { feedback: null, onFeedback: noop, onReport: noop }, 'messageMenu.like'],
  ['ai-disclosure', { onLearnMore: noop }, 'voice.disclosure.aiNotice'],
];

const opacityOf = (color: unknown): number => {
  if (typeof color !== 'string' || color === 'transparent') return 0;
  const alpha = /^rgba\(.*,\s*([\d.]+)\)$/.exec(color)?.[1];
  return alpha === undefined ? 1 : Number(alpha);
};

const backgroundsBehind = (node: ReturnType<typeof screen.getByText>): number[] => {
  const opacities: number[] = [];
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.props.accessibilityViewIsModal) break;
    const style = StyleSheet.flatten(parent.props.style as object | undefined) as
      | { backgroundColor?: unknown }
      | undefined;
    opacities.push(opacityOf(style?.backgroundColor));
  }
  return opacities;
};

describe.each([
  ['clair', false],
  ['sombre', true],
])('CHAT-PAN-1 · thème %s', (_name, isDark) => {
  beforeEach(() => {
    mockAppearance.isDark = isDark;
  });

  it.each(SHEETS)('CHAT-PAN-1 · rien ne transparaît : %s', async (route, params, text) => {
    const handle = React.createRef<RouterHandle>();
    render(<RouterTestHost ref={handle} />);
    await act(async () => {
      handle.current?.open(route, params);
      await Promise.resolve();
    });

    expect(Math.max(...backgroundsBehind(screen.getByText(text)))).toBe(1);
  });

  it('CHAT-PAN-1 · rien ne transparaît sous la liste des sources', () => {
    render(
      <SourceCitation
        sources={[{ type: 'web', url: 'https://louvre.fr', title: 'Louvre', quote: '' }]}
      />,
    );
    fireEvent.press(screen.getByTestId('source-citation-marker'));

    expect(Math.max(...backgroundsBehind(screen.getByTestId('source-citation-title')))).toBe(1);
  });

  it('CHAT-PAN-1 · les cartes des autres écrans gardent leur couleur', () => {
    expect([lightTheme.cardBackground, darkTheme.cardBackground]).toEqual([
      'rgba(234, 242, 255, 0.66)',
      'rgba(30, 41, 59, 0.66)',
    ]);
  });
});
