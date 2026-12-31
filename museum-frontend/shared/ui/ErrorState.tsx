import type { ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { LiquidButton } from '@/shared/ui/LiquidButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { errorStateTokens } from '@/shared/ui/tokens';

export interface ErrorStateProps {
  title: string;
  description?: string;
  onRetry?: () => void | Promise<void>;
  onDismiss?: () => void;
  retryLabel?: string;
  testID?: string;
}

export function ErrorState({
  title,
  description,
  onRetry,
  onDismiss,
  retryLabel,
  testID,
}: ErrorStateProps): ReactElement {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <View
      style={[styles.container, { backgroundColor: theme.warningBackground }]}
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <View style={styles.iconRow}>
        <Ionicons
          name={errorStateTokens.iconName as keyof typeof Ionicons.glyphMap}
          size={24}
          color={theme.warningText}
        />
        <Text style={[styles.title, { color: theme.textPrimary }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {description !== undefined && (
        <Text style={[styles.description, { color: theme.textSecondary }]}>{description}</Text>
      )}
      {(onRetry !== undefined || onDismiss !== undefined) && (
        <View style={styles.actions}>
          {onRetry !== undefined && (
            <LiquidButton
              variant="primary"
              size="sm"
              label={retryLabel ?? t('common.retry')}
              onPress={onRetry}
              iconName="refresh-outline"
              testID={testID !== undefined ? `${testID}-retry` : undefined}
            />
          )}
          {onDismiss !== undefined && (
            <LiquidButton
              variant="secondary"
              size="sm"
              label={t('common.dismiss')}
              onPress={onDismiss}
              iconName="close-outline"
              hapticOnPress={false}
              testID={testID !== undefined ? `${testID}-dismiss` : undefined}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-start',
    padding: errorStateTokens.layout.padding,
    gap: errorStateTokens.layout.gap,
    borderRadius: errorStateTokens.layout.inlineRadius,
  },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontWeight: '600', flexShrink: 1 },
  description: { fontSize: 14 },
  actions: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
});
