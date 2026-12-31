import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { DashboardSessionCard } from '@/features/chat';
import { SwipeableConversationCard } from '@/features/conversation/ui/SwipeableConversationCard';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

interface ConversationItemProps {
  item: DashboardSessionCard;
  editMode: boolean;
  isSelected: boolean;
  isSaved: boolean;
  toggleSelection: (id: string) => void;
  toggleSavedSession: (id: string) => void;
  confirmDelete: (ids: string[]) => void;
}

const SelectionMark = ({ isSelected }: { isSelected: boolean }) => {
  const { theme } = useTheme();
  return (
    <Ionicons
      name={isSelected ? 'checkbox' : 'square-outline'}
      size={semantic.chat.iconSize}
      color={isSelected ? theme.primary : theme.textSecondary}
    />
  );
};

export const ConversationItem = memo(function ConversationItem({
  item,
  editMode,
  isSelected,
  isSaved,
  toggleSelection,
  toggleSavedSession,
  confirmDelete,
}: ConversationItemProps) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const title = item.title ?? t('carnet.untitledSession');
  const details = [
    item.subtitle,
    item.timeLabel,
    t('conversations.message_count', { count: item.messageCount }),
  ].filter((detail) => detail !== null);

  return (
    <SwipeableConversationCard
      editMode={editMode}
      onDelete={() => {
        confirmDelete([item.id]);
      }}
    >
      <Pressable
        testID="carnet-row"
        style={[
          styles.card,
          { borderColor: theme.cardBorder, backgroundColor: theme.cardBackground },
        ]}
        onPress={() => {
          if (editMode) toggleSelection(item.id);
          else router.push(`/(stack)/chat/${item.id}`);
        }}
        onLongPress={() => {
          if (!editMode) toggleSavedSession(item.id);
        }}
        accessibilityHint={
          editMode || isSaved ? undefined : t('a11y.conversations.long_press_hint')
        }
        accessibilityRole={editMode ? 'checkbox' : 'button'}
        accessibilityState={editMode ? { checked: isSelected } : undefined}
        accessibilityLabel={[
          title,
          ...details,
          ...(isSaved ? [t('conversations.saved_mark')] : []),
        ].join(', ')}
      >
        {editMode ? <SelectionMark isSelected={isSelected} /> : null}
        <View style={styles.texts}>
          <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={2}>
            {title}
          </Text>
          {details.map((detail) => (
            <Text key={detail} style={[styles.detail, { color: theme.textSecondary }]}>
              {detail}
            </Text>
          ))}
        </View>
        {isSaved ? (
          <Ionicons
            testID="carnet-saved-mark"
            name="bookmark"
            size={semantic.chat.iconSize}
            color={theme.primary}
          />
        ) : null}
      </Pressable>
    </SwipeableConversationCard>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.form.gap,
    borderRadius: semantic.card.paddingLarge,
    borderWidth: semantic.input.borderWidth,
    padding: space['3.5'],
  },
  texts: { flex: 1, gap: semantic.card.gapTiny },
  title: { fontSize: semantic.card.bodySize, fontWeight: '700' },
  detail: { fontSize: semantic.form.labelSize },
});
