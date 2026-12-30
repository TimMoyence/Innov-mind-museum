import '../helpers/test-utils';
import { render, screen } from '@testing-library/react-native';
import { Image } from 'expo-image';
import type { ReactElement } from 'react';

import { makeMuseumWithDistance } from '../helpers/factories/museum.factories';

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { children: ReactElement }) => children,
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: ReactElement }) => children,
  SwipeDirection: { LEFT: 'left', RIGHT: 'right' },
}));

import { ChatInput } from '@/features/chat/ui/ChatInput';
import { VisitSummarySheetContent } from '@/features/chat/ui/VisitSummarySheetContent';
import { DailyArtCard } from '@/features/daily-art/ui/DailyArtCard';
import { MuseumDetailEnrichment } from '@/features/museum/ui/MuseumDetailEnrichment';
import { MuseumSheetEnrichmentBody } from '@/features/museum/ui/MuseumSheetEnrichmentBody';

const PORTRAIT = 'https://images.test/portrait.jpg';
const enriched = { imageUrl: PORTRAIT } as never;
const enrichment = { data: enriched, status: 'ready' } as never;

const PICTURES: [string, ReactElement][] = [
  [
    'visit summary',
    <VisitSummarySheetContent
      key="summary"
      close={jest.fn()}
      summary={{
        museumName: 'Louvre',
        artworks: [{ title: 'Mona Lisa', imageUrl: PORTRAIT }],
        roomsVisited: [],
        duration: { startedAt: '', endedAt: '', minutes: 0 },
        messageCount: 2,
        expertiseLevel: null,
      }}
    />,
  ],
  [
    'museum page',
    <MuseumDetailEnrichment
      key="page"
      enriched={enriched}
      museumName="Louvre"
      hoursDisplay={null}
      showEnrichmentLoader={false}
      showEmptyEnrichment={false}
      showErrorAsEmpty={false}
      styles={{} as never}
    />,
  ],
  [
    'museum sheet',
    <MuseumSheetEnrichmentBody
      key="sheet"
      museum={makeMuseumWithDistance()}
      enrichment={enrichment}
      enriched={enriched}
      hoursDisplay={null}
      hasRichContent
      showEnrichmentLoader={false}
      hoursToneColor="black"
    />,
  ],
  [
    'artwork of the day',
    <DailyArtCard
      key="daily"
      artwork={{ title: 'Mona Lisa', artist: 'Leonardo', imageUrl: PORTRAIT } as never}
      isSaved={false}
      onSave={jest.fn()}
      onSkip={jest.fn()}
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
      render(picture);
      const positions = screen
        .UNSAFE_queryAllByType(Image)
        .map((image) => (image.props as { contentPosition?: unknown }).contentPosition);
      screen.unmount();
      return [place, positions];
    });
    expect(seen).toEqual(PICTURES.map(([place]) => [place, ['top']]));
  });
});
