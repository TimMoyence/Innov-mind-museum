import { I18nManager, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { RoundButton } from '@/features/chat/ui/RoundButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic } from '@/shared/ui/tokens';

interface ChatHeaderProps {
  sessionTitle: string | null;
  isClosing: boolean;
  onClose: () => void;
  onOpenMenu: () => void;
}

export function ChatHeader({ sessionTitle, isClosing, onClose, onOpenMenu }: ChatHeaderProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <View style={styles.header}>
      <RoundButton
        testID="chat-back-button"
        icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
        label={t('a11y.chat.close')}
        isDisabled={isClosing}
        onPress={onClose}
      />
      <View style={styles.titles}>
        <Text
          style={[styles.title, { color: theme.textPrimary }]}
          numberOfLines={1}
          accessibilityRole="header"
          testID="chat-header-title"
        >
          {sessionTitle ?? t('chat.fallback_title')}
        </Text>
        <Text style={[styles.assistant, { color: theme.textSecondary }]}>
          {t('chat.assistant_label')}
        </Text>
      </View>
      <RoundButton
        testID="chat-menu-button"
        icon="ellipsis-horizontal"
        label={t('chat.menu.open')}
        onPress={onOpenMenu}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.chat.gap,
    marginBottom: semantic.section.gapSmall,
  },
  titles: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontSize: fontSize.base,
    fontWeight: '700',
  },
  assistant: {
    fontSize: fontSize.xs,
  },
});
