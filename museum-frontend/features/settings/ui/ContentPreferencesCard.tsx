import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useContentPreferences } from '@/features/settings/application/useContentPreferences';
import { CONTENT_PREFERENCES } from '@/shared/types/content-preference';
import { ErrorState } from '@/shared/ui/ErrorState';
import { GlassCard } from '@/shared/ui/GlassCard';
import { SwitchRow } from '@/shared/ui/SwitchRow';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';

export const ContentPreferencesCard = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { isSaving, toggle, isSelected, error, clearError } = useContentPreferences();

  return (
    <GlassCard title={t('settings.content_preferences.title')}>
      <Text style={[styles.hint, { color: theme.textSecondary }]}>
        {t('settings.content_preferences.subtitle')}
      </Text>
      {error ? <ErrorState variant="inline" title={error} onDismiss={clearError} /> : null}
      {CONTENT_PREFERENCES.map((preference) => (
        <SwitchRow
          key={preference}
          label={t(`settings.content_preferences.options.${preference}.label`)}
          hint={t(`settings.content_preferences.options.${preference}.hint`)}
          value={isSelected(preference)}
          onChange={() => void toggle(preference)}
          isBusy={isSaving}
        />
      ))}
    </GlassCard>
  );
};

const styles = StyleSheet.create({ hint: { fontSize: semantic.form.labelSize } });
