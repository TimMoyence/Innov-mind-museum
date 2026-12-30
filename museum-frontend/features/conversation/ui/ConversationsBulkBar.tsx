import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LiquidButton } from '@/shared/ui/LiquidButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';

interface ConversationsBulkBarProps {
  selectedCount: number;
  onSelectAll: () => void;
  onDeleteSelected: () => void;
  isDeleting: boolean;
}

export const ConversationsBulkBar = ({
  selectedCount,
  onSelectAll,
  onDeleteSelected,
  isDeleting,
}: ConversationsBulkBarProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.bulkBar,
        { backgroundColor: theme.cardBackground, borderTopColor: theme.cardBorder },
      ]}
    >
      <LiquidButton
        variant="secondary"
        size="sm"
        iconName="checkmark-done-outline"
        label={t('conversations.select_all')}
        onPress={onSelectAll}
        hapticOnPress={false}
      />
      <LiquidButton
        variant="destructive"
        size="sm"
        iconName="trash-outline"
        label={t('conversations.delete_selected', { count: selectedCount })}
        disabled={isDeleting}
        onPress={onDeleteSelected}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: semantic.list.itemPaddingX,
    paddingVertical: semantic.list.itemPaddingY,
    borderTopWidth: semantic.list.separatorWidth,
    gap: semantic.section.gap,
  },
});
