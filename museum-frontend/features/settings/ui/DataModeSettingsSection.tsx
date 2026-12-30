import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useLatestSaveOutcome } from '@/features/settings/application/useLatestSaveOutcome';
import { useDataModePreferenceStore } from '@/features/settings/dataModeStore';
import { SaveRefusalNotice } from '@/features/settings/ui/SaveRefusalNotice';
import { ChoicePills } from '@/shared/ui/ChoicePills';
import { GlassCard } from '@/shared/ui/GlassCard';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';

export const DataModeSettingsSection = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { preference, setPreference } = useDataModePreferenceStore();
  const { refusal, track } = useLatestSaveOutcome();

  return (
    <GlassCard title={t('settings.dataMode.title')}>
      <ChoicePills
        choices={[
          { value: 'auto', label: t('settings.dataMode.auto') },
          { value: 'low', label: t('settings.dataMode.low') },
          { value: 'normal', label: t('settings.dataMode.normal') },
        ]}
        selected={preference}
        onSelect={(mode) => void track(setPreference(mode))}
      />
      <SaveRefusalNotice refusal={refusal} />
      {preference === 'auto' ? (
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          {t('settings.dataMode.description')}
        </Text>
      ) : null}
    </GlassCard>
  );
};

const styles = StyleSheet.create({ hint: { fontSize: semantic.form.labelSize } });
