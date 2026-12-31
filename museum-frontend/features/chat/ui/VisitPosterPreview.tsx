import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { VisitPoster as Poster } from '@/features/chat/application/visitPosters';
import { useSharePoster } from '@/features/chat/application/useSharePoster';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { semantic, space } from '@/shared/ui/tokens';

import { VisitPoster } from './VisitPoster';

const MAX_WIDTH = 360;
const NEXT_POSTER_PEEK = space['12'];
const HEIGHT_SHARE = 0.55;

export const VisitPosterPreview = ({ posters }: { posters: readonly Poster[] }) => {
  const { width: windowWidth, height } = useWindowDimensions();
  const available = Math.min(
    MAX_WIDTH,
    windowWidth - 2 * semantic.screen.padding - NEXT_POSTER_PEEK,
    (height * HEIGHT_SHARE * 4) / 5,
  );
  const width = 4 * Math.floor(available / 4);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={width + semantic.screen.gap}
      decelerationRate="fast"
      contentContainerStyle={styles.list}
    >
      {posters.map((poster) => (
        <SharedPoster key={poster.title} poster={poster} width={width} />
      ))}
    </ScrollView>
  );
};

const SharedPoster = ({ poster, width }: { poster: Poster; width: number }) => {
  const { t } = useTranslation();
  const view = useRef<View>(null);
  const [isReady, setIsReady] = useState(false);
  const { share, isSharing } = useSharePoster(view);
  const markReady = useCallback(() => {
    setIsReady(true);
  }, []);

  return (
    <View style={styles.page}>
      <VisitPoster ref={view} poster={poster} width={width} onReady={markReady} />
      <LiquidButton
        testID="visit-poster-share"
        iconName="share-outline"
        label={t('chat.share_response')}
        loading={!isReady || isSharing}
        onPress={share}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: semantic.screen.gap,
    paddingHorizontal: semantic.screen.padding,
    paddingBottom: semantic.modal.padding,
  },
  page: { gap: semantic.screen.gap },
});
