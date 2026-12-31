import '../helpers/test-utils';
import { screen } from '@testing-library/react-native';
import { Image } from 'expo-image';
import type { ReactElement } from 'react';

import { setParams } from '../helpers/secondary-pages.setup';
import { renderWithQueryClient } from '../helpers/data/renderWithQueryClient';

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { children: ReactElement }) => children,
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: ReactElement }) => children,
  SwipeDirection: { LEFT: 'left', RIGHT: 'right' },
}));

import MuseumDetailScreen from '@/app/(stack)/museum-detail';
import { ChatInput } from '@/features/chat/ui/ChatInput';
import { VisitSummarySheetContent } from '@/features/chat/ui/VisitSummarySheetContent';
import { DailyArtCard } from '@/features/daily-art/ui/DailyArtCard';

const PORTRAIT = 'https://images.test/portrait.jpg';
setParams({ name: 'Louvre', imageUrl: PORTRAIT });

const PICTURES: [string, ReactElement][] = [
  [
    'visit summary',
    <VisitSummarySheetContent
      key="summary"
      close={jest.fn()}
      summary={{
        museumName: 'Louvre',
        artworks: [{ title: 'Mona Lisa', imageUrl: PORTRAIT }],
        posters: [],
        roomsVisited: [],
        duration: { startedAt: '', endedAt: '', minutes: 0 },
        messageCount: 2,
        expertiseLevel: null,
      }}
    />,
  ],
  ['museum page', <MuseumDetailScreen key="page" />],
  [
    'artwork of the day',
    <DailyArtCard
      key="daily"
      artwork={{ title: 'Mona Lisa', artist: 'Leonardo', imageUrl: PORTRAIT } as never}
      onDismiss={jest.fn()}
    />,
  ],
  [
    'photo about to be sent',
    <ChatInput key="input" value="" onChangeText={jest.fn()} imageUri={PORTRAIT} />,
  ],
];

describe('cropped pictures', () => {
  it('APP-IMAGE-1 · les vignettes sont cadrées par le haut', () => {
    const seen = PICTURES.map(([place, picture]) => {
      renderWithQueryClient(picture);
      const positions = screen
        .UNSAFE_queryAllByType(Image)
        .map((image) => (image.props as { contentPosition?: unknown }).contentPosition);
      screen.unmount();
      return [place, positions];
    });
    expect(seen).toEqual(PICTURES.map(([place]) => [place, ['top']]));
  });
});
