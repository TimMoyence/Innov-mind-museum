import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ChatUiMessage } from '@/features/chat/application/useChatSession';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic, space } from '@/shared/ui/tokens';

interface FeedbackSectionProps {
  message: ChatUiMessage;
  onRetry?: (message: ChatUiMessage) => void;
}

export const FeedbackSection = memo(function FeedbackSection({
  message,
  onRetry,
}: FeedbackSectionProps) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <>
      {message.sendFailed && onRetry ? (
        <View style={styles.failedRow}>
          <Text style={[styles.failedText, { color: theme.error }]}>{t('chat.sendFailed')}</Text>
          <LiquidButton
            variant="secondary"
            size="sm"
            iconName="refresh-outline"
            label={t('common.retry')}
            tint={{ primary: theme.error, primaryContrast: theme.primaryContrast }}
            onPress={() => {
              onRetry(message);
            }}
          />
        </View>
      ) : null}
      {message.role === 'assistant' && message.cached ? (
        <Text style={[styles.cachedBadge, { color: theme.timestamp }]}>
          {t('chat.cachedResponse')}
        </Text>
      ) : null}
    </>
  );
});

const styles = StyleSheet.create({
  failedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: semantic.chat.gap,
    marginTop: space['1'],
  },
  failedText: {
    fontSize: semantic.section.labelSize,
    fontWeight: '500',
  },
  cachedBadge: {
    fontSize: fontSize['xs-'],
    fontStyle: 'italic',
    marginTop: space['1'],
    alignSelf: 'flex-start',
  },
});
