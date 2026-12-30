import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { useLatestSaveOutcome } from '@/features/settings/application/useLatestSaveOutcome';
import type { GuideLevel } from '@/features/settings/runtimeSettings';
import { useRuntimeSettingsStore } from '@/features/settings/infrastructure/runtimeSettingsStore';
import { ContentPreferencesCard } from '@/features/settings/ui/ContentPreferencesCard';
import { SaveRefusalNotice } from '@/features/settings/ui/SaveRefusalNotice';
import { LANGUAGE_OPTIONS } from '@/shared/config/supportedLocales';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ChoicePills } from '@/shared/ui/ChoicePills';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic } from '@/shared/ui/tokens';

const GUIDE_LEVELS: GuideLevel[] = ['beginner', 'intermediate', 'expert'];

export default function PreferencesScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { language, setLanguage } = useI18n();
  const storeMuseumMode = useRuntimeSettingsStore((s) => s.defaultMuseumMode);
  const storeGuideLevel = useRuntimeSettingsStore((s) => s.guideLevel);
  const isHydrated = useRuntimeSettingsStore((s) => s._hydrated);
  const [draftMuseumMode, setMuseumMode] = useState<boolean | null>(null);
  const [draftGuideLevel, setGuideLevel] = useState<GuideLevel | null>(null);
  const museumMode = draftMuseumMode ?? storeMuseumMode;
  const guideLevel = draftGuideLevel ?? storeGuideLevel;
  const { refusal, saved, track } = useLatestSaveOutcome();
  const hint = [styles.hint, { color: theme.textSecondary }];

  const storeSetMuseumMode = useRuntimeSettingsStore((s) => s.setDefaultMuseumMode);
  const storeSetGuideLevel = useRuntimeSettingsStore((s) => s.setGuideLevel);

  const onSave = async () => {
    const outcome = await track(
      Promise.all([storeSetMuseumMode(museumMode), storeSetGuideLevel(guideLevel)]).then(
        (refusals) => refusals.find((r) => r !== null) ?? null,
      ),
    );
    if (outcome === null) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  return (
    <LiquidScreen title={t('preferences.title')} scroll>
      {isHydrated ? (
        <>
          <GlassCard title={t('preferences.language_label')}>
            <Text style={hint}>{t('preferences.language_hint')}</Text>
            <ChoicePills
              choices={LANGUAGE_OPTIONS.map(({ code, nativeLabel }) => ({
                value: code,
                label: nativeLabel,
                accessibilityLabel: t('a11y.preferences.language_button', {
                  language: nativeLabel,
                }),
              }))}
              selected={language}
              onSelect={setLanguage}
            />
          </GlassCard>

          <GlassCard title={t('preferences.museum_mode_label')}>
            <View style={styles.switchRow}>
              <Text style={[hint, styles.switchHint]}>{t('preferences.museum_mode_hint')}</Text>
              <Switch
                value={museumMode}
                onValueChange={setMuseumMode}
                accessibilityRole="switch"
                accessibilityLabel={t('a11y.preferences.museum_mode_switch')}
                accessibilityState={{ checked: museumMode }}
              />
            </View>
            <LiquidButton
              variant="secondary"
              label={t('preferences.learn_guided')}
              accessibilityLabel={t('a11y.preferences.learn_guided')}
              onPress={() => {
                router.push('/(stack)/guided-museum-mode');
              }}
            />
          </GlassCard>

          <GlassCard title={t('preferences.guide_level_label')}>
            <Text style={hint}>{t('preferences.guide_level_hint')}</Text>
            <ChoicePills
              testID="preferences-guide-levels"
              choices={GUIDE_LEVELS.map((level) => ({
                value: level,
                label: t(`guideLevel.${level}`),
                accessibilityLabel: t('a11y.preferences.guide_level_button', {
                  level: t(`guideLevel.${level}`),
                }),
              }))}
              selected={guideLevel}
              onSelect={setGuideLevel}
            />
          </GlassCard>
        </>
      ) : (
        <ActivityIndicator color={theme.primary} accessibilityLabel={t('preferences.loading')} />
      )}

      {saved ? (
        <Text style={[styles.hint, { color: theme.success }]}>{t('preferences.saved')}</Text>
      ) : null}
      <SaveRefusalNotice refusal={refusal} />
      <LiquidButton
        label={t('preferences.save_button')}
        accessibilityLabel={t('a11y.preferences.save')}
        onPress={onSave}
      />

      <ContentPreferencesCard />
      <LiquidButton
        variant="secondary"
        label={t('settings.privacy_short')}
        accessibilityLabel={t('a11y.settings.privacy_link')}
        onPress={() => {
          router.push('/(stack)/privacy');
        }}
      />
    </LiquidScreen>
  );
}

const styles = StyleSheet.create({
  hint: {
    fontSize: fontSize.xs,
    lineHeight: semantic.card.paddingLarge,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.card.gapSmall,
  },
  switchHint: { flex: 1 },
});
