import { useCallback, useState } from 'react';

import { ticketApi } from '@/features/support/infrastructure/ticketApi';
import type { components } from '@/shared/api/generated/openapi';
import { usePagedList } from '@/shared/data/usePagedList';
import { getErrorMessage } from '@/shared/lib/errors';

type TicketDTO = components['schemas']['TicketDTO'];
export type TicketFilter = TicketDTO['status'] | 'all';

export const STATUS_OPTIONS: TicketFilter[] = ['all', 'open', 'in_progress', 'resolved', 'closed'];

const PAGE_LIMIT = 15;

export function useTicketsListScreen() {
  const [statusFilter, setStatusFilter] = useState<TicketFilter>('all');

  const fetchPage = useCallback(
    (page: number) =>
      ticketApi.listTickets({
        page,
        limit: PAGE_LIMIT,
        status: statusFilter === 'all' ? undefined : statusFilter,
      }),
    [statusFilter],
  );
  const { rows, isKnown, reading, error, refresh, loadMore, retry, dismissError } =
    usePagedList<TicketDTO>(fetchPage, getErrorMessage);

  return {
    tickets: rows,
    isKnown,
    isLoading: reading === 'first',
    isRefreshing: reading === 'refresh',
    isLoadingMore: reading === 'next',
    error,
    statusFilter,
    refresh,
    loadMore,
    handleStatusFilter: setStatusFilter,
    retry,
    dismissError,
  };
}
