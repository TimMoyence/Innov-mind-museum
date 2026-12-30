import { ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { GuideLevel } from '@/features/settings/runtimeSettings.pure';
import { LANGUAGE_OPTIONS } from '@/shared/config/supportedLocales';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { TextLines } from '@/shared/ui/TextLines';
import { useTheme } from '@/shared/ui/ThemeContext';

interface CurrentPreferencesCardProps {
  locale: string;
  museumMode: boolean;
  guideLevel: GuideLevel;
  isLoading: boolean;
  onOpenPreferences: () => void;
}

export function CurrentPreferencesCard({
  locale,
  museumMode,
  guideLevel,
  isLoading,
  onOpenPreferences,
}: CurrentPreferencesCardProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <GlassCard title={t('settings.current_preferences')}>
      {isLoading ? (
        <ActivityIndicator
          color={theme.primary}
          accessibilityLabel={t('settings.loading_preferences')}
        />
      ) : (
        <TextLines
          lines={[
            t('settings.locale_label', {
              locale: LANGUAGE_OPTIONS.find((o) => o.code === locale)?.nativeLabel ?? locale,
            }),
            t('settings.museum_mode_label', {
              mode: museumMode ? t('common.on') : t('common.off'),
            }),
            t('settings.guide_level_label', { level: t(`guideLevel.${guideLevel}`) }),
          ]}
          style={{ color: theme.textPrimary }}
        />
      )}
      <LiquidButton label={t('settings.open_preferences')} onPress={onOpenPreferences} />
    </GlassCard>
  );
}
