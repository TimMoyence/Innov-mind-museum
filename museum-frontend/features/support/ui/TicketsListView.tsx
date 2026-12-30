import { useCallback } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { STATUS_OPTIONS } from '@/features/support/application/useTicketsListScreen';
import { TicketBadges } from '@/features/support/ui/TicketBadges';
import { formatTicketDate } from '@/features/support/ui/ticketHelpers';
import type { components } from '@/shared/api/generated/openapi';
import { ChoicePills } from '@/shared/ui/ChoicePills';
import { ErrorState } from '@/shared/ui/ErrorState';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { semantic, space, fontSize } from '@/shared/ui/tokens';
import { useTheme } from '@/shared/ui/ThemeContext';

type TicketDTO = components['schemas']['TicketDTO'];
type TicketStatus = TicketDTO['status'];

export interface TicketsListViewProps {
  tickets: TicketDTO[];
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  error: string | null;
  statusFilter: TicketStatus | 'all';
  loadTickets: (requestedPage: number, isRefresh?: boolean) => Promise<void>;
  loadMore: () => Promise<void>;
  handleStatusFilter: (newStatus: TicketStatus | 'all') => void;
  statusLabel: (s: TicketStatus | 'all') => string;
  dismissError: () => void;
}

const openCreateTicket = () => {
  router.push('/(stack)/create-ticket');
};

export const TicketsListView = ({
  tickets,
  isLoading,
  isRefreshing,
  isLoadingMore,
  error,
  statusFilter,
  loadTickets,
  loadMore,
  handleStatusFilter,
  statusLabel,
  dismissError,
}: TicketsListViewProps) => {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();

  const renderTicketItem = useCallback(
    ({ item }: { item: TicketDTO }) => (
      <Pressable
        onPress={() => {
          router.push({ pathname: '/(stack)/ticket-detail', params: { ticketId: item.id } });
        }}
        accessibilityRole="button"
        accessibilityLabel={item.subject}
      >
        <GlassCard title={item.subject}>
          <TicketBadges status={item.status} priority={item.priority} />
          <View style={styles.metaRow}>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>
              {formatTicketDate(item.createdAt, i18n.language)}
            </Text>
            {item.messageCount !== undefined && (
              <Text style={[styles.meta, { color: theme.primary }]}>
                {t('tickets.messageCount', { count: item.messageCount })}
              </Text>
            )}
          </View>
        </GlassCard>
      </Pressable>
    ),
    [theme, t, i18n.language],
  );

  return (
    <LiquidScreen title={t('tickets.title')} contentStyle={styles.screen}>
      <ChoicePills
        choices={STATUS_OPTIONS.map((value) => ({ value, label: statusLabel(value) }))}
        selected={statusFilter}
        onSelect={handleStatusFilter}
      />

      {error ? (
        <ErrorState variant="inline" title={error} onDismiss={dismissError} testID="error-notice" />
      ) : null}

      <LiquidButton label={t('tickets.create')} onPress={openCreateTicket} />

      {isLoading ? (
        <ActivityIndicator size="large" color={theme.primary} />
      ) : (
        <FlashList
          data={tickets}
          keyExtractor={(item) => item.id}
          renderItem={renderTicketItem}
          contentContainerStyle={styles.listContent}
          refreshing={isRefreshing}
          onRefresh={() => void loadTickets(1, true)}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            isLoadingMore ? <ActivityIndicator size="small" color={theme.primary} /> : null
          }
          ListEmptyComponent={
            <GlassCard title={t('tickets.noTickets')}>
              <Text style={{ color: theme.textSecondary }}>{t('tickets.noTicketsDesc')}</Text>
              <LiquidButton label={t('tickets.createFirst')} onPress={openCreateTicket} />
            </GlassCard>
          }
          ItemSeparatorComponent={ItemSeparator}
        />
      )}
    </LiquidScreen>
  );
};

const separatorStyle = { height: space['2.5'] } as const;
const ItemSeparator = () => <View style={separatorStyle} />;

const styles = StyleSheet.create({
  screen: { gap: semantic.screen.gapSmall },
  listContent: { paddingBottom: semantic.screen.paddingLarge },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  meta: { fontSize: fontSize.xs },
});
