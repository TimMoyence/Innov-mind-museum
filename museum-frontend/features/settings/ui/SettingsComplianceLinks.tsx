import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import type { Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { GlassCard } from '@/shared/ui/GlassCard';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, fontSize } from '@/shared/ui/tokens';

const LINKS = [
  {
    path: '/(stack)/terms',
    title: 'settings.terms_of_service',
    description: 'settings.terms_desc',
    label: 'a11y.settings.terms_link',
  },
  {
    path: '/(stack)/privacy',
    title: 'settings.privacy_short',
    description: 'settings.privacy_desc',
    label: 'a11y.settings.privacy_link',
  },
  {
    path: '/(stack)/support',
    title: 'settings.support',
    description: 'settings.support_desc',
    label: 'a11y.settings.support_link',
  },
  {
    path: '/(stack)/onboarding',
    title: 'settings.onboarding_help',
    description: 'settings.onboarding_desc',
    label: 'a11y.settings.onboarding_link',
  },
] as const;

interface SettingsComplianceLinksProps {
  onNavigate: (path: Href) => void;
  onExportData: () => void;
  isExporting: boolean;
}

export const SettingsComplianceLinks = ({
  onNavigate,
  onExportData,
  isExporting,
}: SettingsComplianceLinksProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const row = [styles.row, { borderColor: theme.cardBorder, backgroundColor: theme.surface }];
  const texts = (title: string, description: string) => (
    <>
      <Text style={[styles.title, { color: theme.textPrimary }]}>{title}</Text>
      <Text style={[styles.description, { color: theme.textSecondary }]}>{description}</Text>
    </>
  );

  return (
    <GlassCard title={t('settings.compliance_title')}>
      {LINKS.map(({ path, title, description, label }) => (
        <Pressable
          key={path}
          style={row}
          onPress={() => {
            onNavigate(path);
          }}
          accessibilityRole="link"
          accessibilityLabel={t(label)}
        >
          {texts(t(title), t(description))}
        </Pressable>
      ))}
      <Pressable
        style={row}
        onPress={onExportData}
        disabled={isExporting}
        accessibilityRole="button"
        accessibilityLabel={t('a11y.settings.export_data')}
      >
        {isExporting ? (
          <ActivityIndicator color={theme.primary} />
        ) : (
          texts(t('settings.export_data'), t('settings.export_data_desc'))
        )}
      </Pressable>
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  row: {
    borderRadius: semantic.card.radiusCompact,
    borderWidth: semantic.input.borderWidth,
    padding: semantic.card.paddingCompact,
    gap: semantic.card.gapTiny,
  },
  title: {
    fontWeight: '700',
    fontSize: semantic.card.bodySize,
  },
  description: {
    lineHeight: fontSize.lg,
    fontSize: semantic.card.captionSize,
  },
});
