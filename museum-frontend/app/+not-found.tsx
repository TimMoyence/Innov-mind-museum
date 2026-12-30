import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

export default function NotFoundScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: t('notFound.screen_title') }} />
      <LiquidScreen contentStyle={styles.screen}>
        <GlassCard style={styles.card}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>{t('notFound.title')}</Text>
          <LiquidButton
            label={t('notFound.button')}
            accessibilityRole="link"
            accessibilityLabel={t('a11y.notFound.home')}
            onPress={() => {
              router.replace('/');
            }}
          />
        </GlassCard>
      </LiquidScreen>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: semantic.modal.padding,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    padding: semantic.modal.padding,
    gap: semantic.card.gap,
  },
  title: {
    fontSize: space['5.5'],
    fontWeight: '700',
    textAlign: 'center',
  },
});
