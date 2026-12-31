import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/ui/EmptyState';
import { SearchField } from '@/shared/ui/SearchField';
import { semantic, space } from '@/shared/ui/tokens';
import { SkeletonConversationCard } from '@/shared/ui/SkeletonConversationCard';
import type { MuseumWithDistance } from '../application/useMuseumDirectory';
import { MuseumCard } from './MuseumCard';

interface MuseumDirectoryListProps {
  museums: MuseumWithDistance[];
  isLoading: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onMuseumPress: (museum: MuseumWithDistance) => void;
  onRefresh: () => void;
  isUnknown?: boolean;
}

export const MuseumDirectoryList = ({
  museums,
  isLoading,
  searchQuery,
  onSearchChange,
  onMuseumPress,
  onRefresh,
  isUnknown = false,
}: MuseumDirectoryListProps) => {
  const { t } = useTranslation();

  const renderItem = useCallback(
    ({ item }: { item: MuseumWithDistance }) => (
      <MuseumCard museum={item} onPress={onMuseumPress} />
    ),
    [onMuseumPress],
  );

  return (
    <>
      <SearchField
        value={searchQuery}
        onChangeText={onSearchChange}
        placeholder={t('museumDirectory.search_placeholder')}
        label={t('a11y.museum.search_input')}
      />

      {isLoading ? (
        <View
          style={styles.skeletonList}
          accessibilityRole="progressbar"
          accessibilityLabel={t('a11y.museum.skeleton_loading')}
        >
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonConversationCard key={i} />
          ))}
        </View>
      ) : (
        <FlashList
          data={museums}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          refreshing={false}
          onRefresh={onRefresh}
          ListEmptyComponent={
            isUnknown ? null : (
              <EmptyState
                variant="museums"
                title={t('empty.museums.title')}
                description={t('empty.museums.description')}
                testID="museums-empty-state"
              />
            )
          }
          ItemSeparatorComponent={ItemSeparator}
        />
      )}
    </>
  );
};

const separatorStyle = { height: space['2.5'] } as const;
const ItemSeparator = () => <View style={separatorStyle} />;

const styles = StyleSheet.create({
  skeletonList: {
    marginTop: semantic.screen.gap,
    paddingBottom: semantic.screen.paddingLarge,
  },
  listContent: {
    paddingTop: semantic.screen.gapSmall,
    paddingBottom: semantic.screen.paddingLarge,
  },
});
