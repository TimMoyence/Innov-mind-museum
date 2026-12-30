import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { GlassCard } from '@/shared/ui/GlassCard';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

type ThemeMode = 'system' | 'light' | 'dark';

const THEME_OPTION_KEYS = [
  { value: 'system', key: 'settings.theme_system' },
  { value: 'light', key: 'settings.theme_light' },
  { value: 'dark', key: 'settings.theme_dark' },
] as const satisfies readonly { value: ThemeMode; key: string }[];

interface SettingsThemeCardProps {
  mode: ThemeMode;
  onSetMode: (mode: ThemeMode) => void;
}

export const SettingsThemeCard = ({ mode, onSetMode }: SettingsThemeCardProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <GlassCard title={t('settings.appearance')}>
      <View style={styles.themeRow}>
        {THEME_OPTION_KEYS.map((option) => (
          <Pressable
            key={option.value}
            style={[
              styles.themeButton,
              {
                borderColor: theme.cardBorder,
                backgroundColor: theme.surface,
              },
              mode === option.value && {
                borderColor: theme.primary,
                backgroundColor: theme.glassBackground,
              },
            ]}
            onPress={() => {
              onSetMode(option.value);
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.settings.theme_button', { theme: t(option.key) })}
            accessibilityState={{ selected: mode === option.value }}
          >
            <Text
              style={[
                styles.themeButtonText,
                { color: theme.textSecondary },
                mode === option.value && [styles.themeButtonTextSelected, { color: theme.primary }],
              ]}
            >
              {t(option.key)}
            </Text>
          </Pressable>
        ))}
      </View>
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  themeRow: {
    flexDirection: 'row',
    gap: semantic.card.gapSmall,
  },
  themeButton: {
    flex: 1,
    borderRadius: semantic.card.radiusCompact,
    borderWidth: semantic.input.borderWidth,
    paddingVertical: space['2.5'],
    alignItems: 'center',
  },
  themeButtonText: {
    fontSize: semantic.card.bodySize,
    fontWeight: '600',
  },
  themeButtonTextSelected: {
    fontWeight: '700',
  },
});
