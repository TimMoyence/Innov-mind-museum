import { useCallback, useRef } from 'react';
import { FlatList, StyleSheet, View, type ViewToken } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/application/AuthContext';
import { useOnboarding } from '@/features/onboarding/application/useOnboarding';
import {
  OnboardingSlide,
  SLIDE_WIDTH,
  type SlideName,
} from '@/features/onboarding/ui/OnboardingSlide';
import { StepIndicator } from '@/features/onboarding/ui/StepIndicator';
import { useUserProfileStore } from '@/features/settings/infrastructure/userProfileStore';
import { goBack } from '@/shared/lib/goBack';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { semantic } from '@/shared/ui/tokens';

const SLIDES: SlideName[] = ['greeting', 'museumMode', 'cameraIntent', 'walkIntent'];
const VIEWABILITY_CONFIG = { viewAreaCoveragePercentThreshold: 50 };

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList<SlideName>>(null);
  const setHasSeenOnboarding = useUserProfileStore((s) => s.setHasSeenOnboarding);
  const { markOnboardingComplete, isAuthenticated } = useAuth();
  const { currentStep, goToStep, next, isLast } = useOnboarding(SLIDES.length);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const first = viewableItems[0];
      if (first?.index != null) {
        goToStep(first.index);
      }
    },
    [goToStep],
  );

  const handleComplete = useCallback(async () => {
    setHasSeenOnboarding(true);
    if (!isAuthenticated) {
      goBack();
      return;
    }
    try {
      await markOnboardingComplete();
    } catch (err) {
      console.warn('[onboarding] markOnboardingComplete failed', err);
    }
    router.replace('/(tabs)/home');
  }, [isAuthenticated, markOnboardingComplete, setHasSeenOnboarding]);

  const handleNext = useCallback(() => {
    if (isLast) {
      void handleComplete();
      return;
    }
    next();
    flatListRef.current?.scrollToIndex({ index: currentStep + 1, animated: true });
  }, [isLast, next, currentStep, handleComplete]);

  return (
    <LiquidScreen
      contentStyle={[styles.screen, { paddingTop: insets.top + semantic.screen.padding }]}
    >
      <View style={styles.skip}>
        <LiquidButton
          variant="secondary"
          size="sm"
          label={t('onboarding.skip')}
          accessibilityLabel={t('a11y.onboarding.skip')}
          onPress={handleComplete}
        />
      </View>

      <FlatList
        ref={flatListRef}
        data={SLIDES}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(key) => key}
        renderItem={({ item }) => <OnboardingSlide name={item} />}
        getItemLayout={(_, index) => ({
          length: SLIDE_WIDTH,
          offset: SLIDE_WIDTH * index,
          index,
        })}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY_CONFIG}
        contentContainerStyle={styles.carouselContent}
        style={styles.carousel}
        snapToInterval={SLIDE_WIDTH}
        decelerationRate="fast"
      />

      <StepIndicator totalSteps={SLIDES.length} currentStep={currentStep} />

      <View style={styles.footer}>
        <LiquidButton
          size="lg"
          label={isLast ? t('onboarding.get_started') : t('onboarding.next')}
          accessibilityLabel={isLast ? t('a11y.onboarding.get_started') : t('a11y.onboarding.next')}
          onPress={handleNext}
        />
      </View>
    </LiquidScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingHorizontal: semantic.card.paddingLarge,
    paddingBottom: semantic.screen.padding,
  },
  skip: { alignSelf: 'flex-end' },
  carousel: {
    flex: 1,
  },
  carouselContent: {
    alignItems: 'center',
  },
  footer: {
    paddingTop: semantic.card.gapSmall,
    gap: semantic.screen.gapSmall,
  },
});
