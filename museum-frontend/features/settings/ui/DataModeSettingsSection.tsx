import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  useDataModePreferenceStore,
  type DataModePreference,
} from '@/features/settings/dataModeStore';
import { useLatestSaveOutcome } from '@/features/settings/application/useLatestSaveOutcome';
import { SaveRefusalNotice } from '@/features/settings/ui/SaveRefusalNotice';
import { GlassCard } from '@/shared/ui/GlassCard';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

const OPTIONS: DataModePreference[] = ['auto', 'low', 'normal'];

const OPTION_LABEL_KEY = {
  auto: 'settings.dataMode.auto',
  low: 'settings.dataMode.low',
  normal: 'settings.dataMode.normal',
} as const;

export const DataModeSettingsSection = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const preference = useDataModePreferenceStore((s) => s.preference);
  const setPreference = useDataModePreferenceStore((s) => s.setPreference);
  const { refusal, track } = useLatestSaveOutcome();

  return (
    <GlassCard title={t('settings.dataMode.title')}>
      <View style={styles.optionsRow}>
        {OPTIONS.map((option) => {
          const isSelected = preference === option;
          return (
            <Pressable
              key={option}
              style={[
                styles.optionButton,
                {
                  backgroundColor: isSelected ? theme.primary : theme.surface,
                  borderColor: isSelected ? theme.primary : theme.cardBorder,
                },
              ]}
              onPress={() => {
                void track(setPreference(option));
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={t(OPTION_LABEL_KEY[option])}
            >
              <Text
                style={[
                  styles.optionLabel,
                  { color: isSelected ? theme.primaryContrast : theme.textPrimary },
                ]}
              >
                {t(OPTION_LABEL_KEY[option])}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <SaveRefusalNotice refusal={refusal} />

      {preference === 'auto' ? (
        <Text style={[styles.description, { color: theme.textSecondary }]}>
          {t('settings.dataMode.description')}
        </Text>
      ) : null}
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  optionsRow: {
    flexDirection: 'row',
    gap: semantic.card.gapSmall,
  },
  optionButton: {
    flex: 1,
    minHeight: space['14'],
    borderRadius: semantic.card.radiusCompact,
    borderWidth: semantic.input.borderWidth,
    paddingVertical: space['2.5'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    fontWeight: '600',
    fontSize: semantic.form.labelSize,
    textAlign: 'center',
  },
  description: {
    fontSize: semantic.card.captionSize,
  },
});
