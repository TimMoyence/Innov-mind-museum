import { Ionicons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { CityPackState } from '@/features/museum/application/useOfflinePacks';
import { formatBytes } from '@/shared/lib/formatBytes';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { Sheet, SheetText, SheetTitle } from '@/shared/ui/Sheet';
import { useTheme } from '@/shared/ui/ThemeContext';

export interface OfflinePackPromptProps {
  visible: boolean;
  cityName: string;
  packState: CityPackState;
  errorVisible: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onRetry: () => void;
  onDismiss: () => void;
  testID?: string;
}

export function OfflinePackPrompt({
  visible,
  cityName,
  packState,
  errorVisible,
  onAccept,
  onDecline,
  onRetry,
  onDismiss,
  testID,
}: OfflinePackPromptProps): ReactElement {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const renderActions = (): ReactElement => {
    if (errorVisible) {
      return (
        <View style={styles.errorBlock} testID={testID ? `${testID}-error` : undefined}>
          <Text style={[styles.errorText, { color: theme.textPrimary }]}>
            {t('error.offlinePack.download_failed')}
          </Text>
          <View style={styles.actions}>
            <LiquidButton
              variant="secondary"
              size="md"
              label={t('museum.offlinePack.close')}
              onPress={onDismiss}
              testID={testID ? `${testID}-error-close` : undefined}
            />
            <LiquidButton
              variant="primary"
              size="md"
              label={t('museum.offlinePack.retry')}
              onPress={onRetry}
              iconName="refresh-outline"
              testID={testID ? `${testID}-retry` : undefined}
            />
          </View>
        </View>
      );
    }

    if (packState.status === 'active') {
      const percent = Math.round(packState.percentage);
      return (
        <View
          style={styles.progressBlock}
          accessibilityRole="progressbar"
          accessibilityValue={{ now: percent, min: 0, max: 100, text: `${percent.toString()}%` }}
          testID={testID ? `${testID}-progress` : undefined}
        >
          <ActivityIndicator color={theme.primary} />
          <Text style={[styles.percentage, { color: theme.textPrimary }]}>
            {`${percent.toString()}%`}
          </Text>
          <SheetText>{t('museum.offlinePack.downloading')}</SheetText>
        </View>
      );
    }

    if (packState.status === 'complete') {
      return (
        <View style={styles.completeBlock} testID={testID ? `${testID}-complete` : undefined}>
          <Ionicons name="checkmark-circle-outline" size={28} color={theme.primary} />
          <Text style={[styles.completedTitle, { color: theme.textPrimary }]}>
            {t('museum.offlinePack.completed')}
          </Text>
          <SheetText>
            {t('museum.offlinePack.completed_size', { size: formatBytes(packState.bytesOnDisk) })}
          </SheetText>
          <View style={styles.singleAction}>
            <LiquidButton
              variant="primary"
              size="md"
              label={t('museum.offlinePack.close')}
              onPress={onDismiss}
              testID={testID ? `${testID}-complete-close` : undefined}
            />
          </View>
        </View>
      );
    }

    return (
      <View style={styles.actions}>
        <LiquidButton
          variant="secondary"
          size="md"
          label={t('museum.offlinePack.decline')}
          onPress={onDecline}
          testID={testID ? `${testID}-decline` : undefined}
        />
        <LiquidButton
          variant="primary"
          size="md"
          label={t('museum.offlinePack.accept')}
          onPress={onAccept}
          iconName="cloud-download-outline"
          testID={testID ? `${testID}-accept` : undefined}
        />
      </View>
    );
  };

  return (
    <Sheet
      visible={visible}
      onClose={onDismiss}
      isHeldOpen={packState.status === 'active'}
      testID={testID}
    >
      <SheetTitle>{t('museum.offlinePack.title', { cityName })}</SheetTitle>
      <SheetText>{t('museum.offlinePack.description')}</SheetText>
      <SheetText>{t('museum.offlinePack.transparency')}</SheetText>
      {renderActions()}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 12 },
  singleAction: { flexDirection: 'row' },
  progressBlock: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  percentage: {
    fontSize: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  completeBlock: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  completedTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  errorBlock: {
    gap: 12,
    paddingTop: 4,
  },
  errorText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
