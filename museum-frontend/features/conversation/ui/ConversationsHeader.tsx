import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LiquidButton } from '@/shared/ui/LiquidButton';
import { RoundButton } from '@/shared/ui/RoundButton';
import { semantic } from '@/shared/ui/tokens';

interface ConversationsHeaderProps {
  editMode: boolean;
  isSavedOnly: boolean;
  sortMode: string;
  onToggleEdit: () => void;
  onToggleSortMode: () => void;
  onToggleSavedFilter: () => void;
}

export const ConversationsHeader = ({
  editMode,
  isSavedOnly,
  sortMode,
  onToggleEdit,
  onToggleSortMode,
  onToggleSavedFilter,
}: ConversationsHeaderProps) => {
  const { t } = useTranslation();

  return (
    <View style={styles.menuRow}>
      <RoundButton
        testID="conversations-sort"
        icon="filter-outline"
        label={t('conversations.filter')}
        isMain={sortMode !== 'recent'}
        onPress={onToggleSortMode}
      />
      <RoundButton
        testID="conversations-saved"
        icon={isSavedOnly ? 'bookmark' : 'bookmark-outline'}
        label={t('conversations.saved')}
        isMain={isSavedOnly}
        onPress={onToggleSavedFilter}
      />
      <LiquidButton
        size="sm"
        variant={editMode ? 'primary' : 'secondary'}
        label={editMode ? t('common.cancel') : t('conversations.edit')}
        onPress={onToggleEdit}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  menuRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: semantic.card.gapSmall,
  },
});
