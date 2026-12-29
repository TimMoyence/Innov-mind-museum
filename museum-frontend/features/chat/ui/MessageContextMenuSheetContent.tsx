import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import type { MessageFeedback } from '@/features/chat/application/useMessageFeedback';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic, space } from '@/shared/ui/tokens';

export interface MessageMenuParams {
  feedback: MessageFeedback | null;
  onFeedback: (value: MessageFeedback) => void;
  onReport: () => void;
}

interface MessageContextMenuSheetContentProps extends MessageMenuParams {
  close: () => void;
}

export const MessageContextMenuSheetContent = ({
  feedback,
  onFeedback,
  onReport,
  close,
}: MessageContextMenuSheetContentProps) => {
  const { t } = useTranslation();
  const { theme, isDark } = useTheme();

  const verdict = (value: MessageFeedback, label: string, icon: 'thumbs-up' | 'thumbs-down') => ({
    label,
    icon: feedback === value ? icon : (`${icon}-outline` as const),
    checked: feedback === value,
    onPress: () => {
      onFeedback(value);
    },
  });
  const choices = [
    verdict('positive', t('messageMenu.like'), 'thumbs-up'),
    verdict('negative', t('messageMenu.dislike'), 'thumbs-down'),
    {
      label: t('messageMenu.report'),
      icon: 'flag-outline' as const,
      checked: undefined,
      onPress: onReport,
    },
  ];

  return (
    <View
      style={[
        styles.sheet,
        { backgroundColor: isDark ? theme.glassBackground : theme.primaryContrast },
      ]}
    >
      <View style={[styles.handle, { backgroundColor: theme.cardBorder }]} />
      {choices.map(({ label, icon, checked, onPress }) => (
        <Pressable
          key={label}
          style={[styles.action, { borderBottomColor: theme.separator }]}
          onPress={() => {
            void Haptics.selectionAsync();
            onPress();
            close();
          }}
          accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
          accessibilityLabel={label}
          accessibilityState={checked === undefined ? undefined : { checked }}
        >
          <Ionicons name={icon} size={20} color={checked ? theme.primary : theme.textPrimary} />
          <Text style={[styles.actionLabel, { color: theme.textPrimary }]}>{label}</Text>
        </Pressable>
      ))}
      <Pressable
        style={styles.cancelAction}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel={t('a11y.contextMenu.cancel')}
      >
        <Text style={[styles.cancelLabel, { color: theme.textSecondary }]}>
          {t('common.cancel')}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: semantic.modal.padding,
    paddingTop: semantic.card.paddingCompact,
    paddingBottom: space['9'],
  },
  handle: {
    alignSelf: 'center',
    width: space['9'],
    height: space['1'],
    borderRadius: space['0.5'],
    marginBottom: semantic.screen.gap,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.card.gap,
    paddingVertical: space['3.5'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  actionLabel: {
    fontSize: fontSize.base,
    fontWeight: '500',
  },
  cancelAction: {
    marginTop: semantic.card.gap,
    alignItems: 'center',
    paddingVertical: space['3.5'],
  },
  cancelLabel: {
    fontSize: fontSize.base,
    fontWeight: '600',
  },
});
