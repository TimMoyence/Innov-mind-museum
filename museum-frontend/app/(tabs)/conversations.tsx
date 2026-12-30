import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { HOME_ROUTE } from '@/features/auth/routes';
import { useOfflineQueue } from '@/features/chat/application/useOfflineQueue';
import { useConversationsActions } from '@/features/conversation/application/useConversationsActions';
import { useConversationsBulkMode } from '@/features/conversation/application/useConversationsBulkMode';
import { useConversationsData } from '@/features/conversation/application/useConversationsData';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { ConversationItem } from '@/features/conversation/ui/ConversationItem';
import { ConversationsBulkBar } from '@/features/conversation/ui/ConversationsBulkBar';
import { ConversationSearchBar } from '@/features/conversation/ui/ConversationSearchBar';
import { ConversationsHeader } from '@/features/conversation/ui/ConversationsHeader';
import { EmptyState, type EmptyStateProps } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { SkeletonConversationCard } from '@/shared/ui/SkeletonConversationCard';
import { useTabBarSpace } from '@/shared/ui/tabBar';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic } from '@/shared/ui/tokens';

export default function CarnetScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = useTabBarSpace();
  const [searchQuery, setSearchQuery] = useState('');
  const query = searchQuery.trim().toLowerCase();

  const items = useConversationsStore((s) => s.items);
  const { pendingMessages } = useOfflineQueue();
  const { isLoading, isRefreshing, error, refresh } = useConversationsData();
  const {
    isSavedOnly,
    menuStatus,
    isDeleting,
    sortMode,
    savedSessionIds,
    toggleSortMode,
    toggleSavedFilter,
    toggleSavedSession,
    confirmDeleteSingle,
    confirmDeleteSelected,
  } = useConversationsActions();

  const visibleItems = useMemo(() => {
    const shown = items.filter(
      ({ id, title, subtitle, messageCount }) =>
        (messageCount > 0 || pendingMessages.some(({ sessionId }) => sessionId === id)) &&
        (!isSavedOnly || savedSessionIds.includes(id)) &&
        [title, subtitle, ''].some((field) => field?.toLowerCase().includes(query)),
    );
    return sortMode === 'recent'
      ? shown
      : shown.sort((left, right) => right.messageCount - left.messageCount);
  }, [items, pendingMessages, isSavedOnly, savedSessionIds, query, sortMode]);

  const { editMode, selectedIds, toggleEditMode, toggleSelection, selectAll, resetSelection } =
    useConversationsBulkMode(visibleItems);

  const describeEmpty = (): Omit<EmptyStateProps, 'variant'> => {
    if (query) return { title: t('empty.conversations.title') };
    if (isSavedOnly) return { title: t('conversations.empty_saved') };
    return {
      title: t('carnet.empty.title'),
      description: t('carnet.empty.description'),
      primaryAction: {
        label: t('empty.conversations.actionLabel'),
        iconName: 'chatbubble-outline',
        onPress: () => {
          router.navigate(HOME_ROUTE);
        },
      },
    };
  };

  const renderEmpty = () => {
    if (isLoading) return <SkeletonConversationCard />;
    return error ? null : <EmptyState variant="conversations" {...describeEmpty()} />;
  };

  return (
    <LiquidScreen
      contentStyle={[styles.screen, { paddingTop: insets.top + semantic.screen.gapSmall }]}
    >
      <Text accessibilityRole="header" style={[styles.title, { color: theme.textPrimary }]}>
        {t('carnet.title')}
      </Text>
      <ConversationsHeader
        editMode={editMode}
        isSavedOnly={isSavedOnly}
        sortMode={sortMode}
        onToggleEdit={toggleEditMode}
        onToggleSortMode={toggleSortMode}
        onToggleSavedFilter={toggleSavedFilter}
      />
      <ConversationSearchBar value={searchQuery} onChangeText={setSearchQuery} />
      {menuStatus ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.menuStatus, { color: theme.textSecondary }]}
        >
          {menuStatus}
        </Text>
      ) : null}
      {error ? <ErrorState title={error} onRetry={refresh} testID="error-notice" /> : null}

      <FlashList
        testID="conversation-list"
        data={visibleItems}
        keyExtractor={({ id }) => id}
        renderItem={({ item }) => (
          <ConversationItem
            item={item}
            editMode={editMode}
            isSelected={selectedIds.has(item.id)}
            isSaved={savedSessionIds.includes(item.id)}
            toggleSelection={toggleSelection}
            toggleSavedSession={toggleSavedSession}
            confirmDeleteSingle={confirmDeleteSingle}
          />
        )}
        extraData={[editMode, selectedIds, savedSessionIds]}
        ListEmptyComponent={renderEmpty()}
        ItemSeparatorComponent={ItemSeparator}
        contentContainerStyle={{ paddingBottom: bottomPad }}
        keyboardShouldPersistTaps="handled"
        refreshing={isRefreshing}
        onRefresh={refresh}
      />

      {editMode && selectedIds.size > 0 ? (
        <View style={{ marginBottom: bottomPad }}>
          <ConversationsBulkBar
            selectedCount={selectedIds.size}
            onSelectAll={selectAll}
            onDeleteSelected={() => {
              confirmDeleteSelected(selectedIds);
              resetSelection();
            }}
            isDeleting={isDeleting}
          />
        </View>
      ) : null}
    </LiquidScreen>
  );
}

const ItemSeparator = () => <View style={styles.separator} />;

const styles = StyleSheet.create({
  screen: {
    paddingHorizontal: semantic.card.paddingLarge,
    gap: semantic.card.gapSmall,
  },
  title: { fontSize: fontSize['2xl'], fontWeight: '700', textAlign: 'center' },
  menuStatus: { fontSize: semantic.card.captionSize, textAlign: 'center' },
  separator: { height: semantic.form.gap },
});
