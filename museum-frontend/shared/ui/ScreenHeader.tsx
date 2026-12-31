import type { ReactNode } from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { goBack } from '@/shared/lib/goBack';

import { RoundButton } from './RoundButton';
import { useTheme } from './ThemeContext';
import { fontSize, semantic } from './tokens';

const backIcon = () => (I18nManager.isRTL ? 'chevron-forward' : 'chevron-back');

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  testID?: string;
  backLabel?: string;
  isBackDisabled?: boolean;
  isTab?: boolean;
  onBack?: () => void;
  action?: ReactNode;
}

export const ScreenHeader = ({
  title,
  subtitle,
  testID = 'screen',
  backLabel,
  isBackDisabled,
  isTab = false,
  onBack = goBack,
  action,
}: ScreenHeaderProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <View style={styles.header}>
      {isTab ? null : (
        <RoundButton
          testID={`${testID}-back-button`}
          icon={backIcon()}
          label={backLabel ?? t('common.back')}
          isDisabled={isBackDisabled}
          onPress={onBack}
        />
      )}
      <View style={styles.titles}>
        <Text
          style={[styles.title, isTab && styles.tabTitle, { color: theme.textPrimary }]}
          numberOfLines={2}
          accessibilityRole="header"
          testID={`${testID}-header-title`}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      {action ?? (isTab ? null : <View style={styles.balance} />)}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.chat.gap,
    marginBottom: semantic.section.gapSmall,
  },
  titles: { flex: 1, alignItems: 'center' },
  title: { fontSize: fontSize.base, fontWeight: '700', textAlign: 'center' },
  tabTitle: { fontSize: fontSize['2xl'] },
  subtitle: { fontSize: fontSize.xs },
  balance: { width: semantic.media.sendButtonSize },
});
