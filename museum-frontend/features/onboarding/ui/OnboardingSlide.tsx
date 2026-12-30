import { Dimensions, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic, space } from '@/shared/ui/tokens';

export const SLIDE_WIDTH = Dimensions.get('window').width - 36;

const ICONS = {
  greeting: 'sparkles-outline',
  museumMode: 'business-outline',
  cameraIntent: 'camera-outline',
  walkIntent: 'walk-outline',
} as const;

export type SlideName = keyof typeof ICONS;

export const OnboardingSlide = ({ name }: { name: SlideName }) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const secondary = { color: theme.textSecondary };

  return (
    <Animated.View entering={FadeIn.duration(400)} style={styles.slide}>
      <View style={[styles.icon, { backgroundColor: theme.primaryTint }]}>
        <Ionicons name={ICONS[name]} size={48} color={theme.primary} />
      </View>
      <Text style={[styles.title, { color: theme.textPrimary }]} accessibilityRole="header">
        {t(`onboarding.v2.${name}.title`)}
      </Text>
      <Text style={[styles.description, secondary]}>{t(`onboarding.v2.${name}.description`)}</Text>
      {name === 'greeting' ? (
        <Text style={[styles.notice, secondary]}>{t('ai_disclosure.onboarding_toast')}</Text>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  slide: {
    width: SLIDE_WIDTH,
    paddingHorizontal: semantic.card.paddingLarge,
    justifyContent: 'center',
    alignItems: 'center',
    gap: space['4'],
  },
  icon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: semantic.section.titleSizeLarge, fontWeight: '700', textAlign: 'center' },
  description: { fontSize: fontSize.sm, textAlign: 'center', lineHeight: space['5'] },
  notice: { fontSize: fontSize.xs, textAlign: 'center' },
});
