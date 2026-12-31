import '../helpers/test-utils';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useTicketsListScreen } from '@/features/support/application/useTicketsListScreen';
import { makeSupportTicket } from '../helpers/factories/support.factories';

const mockListTickets = jest.fn();
jest.mock('@/features/support/infrastructure/ticketApi', () => ({
  ticketApi: { listTickets: (params: unknown) => mockListTickets(params) },
}));

const pageOf = (id: string, page: number, totalPages: number) => ({
  data: [makeSupportTicket({ id })],
  total: totalPages,
  page,
  limit: 15,
  totalPages,
});

const openList = async () => {
  mockListTickets.mockResolvedValueOnce(pageOf('tous-1', 1, 2));
  const { result } = renderHook(() => useTicketsListScreen());
  await waitFor(() => {
    expect(result.current.isLoading).toBe(false);
  });
  return result;
};

const shown = (result: Awaited<ReturnType<typeof openList>>) =>
  result.current.tickets.map(({ id }) => id);

describe('useTicketsListScreen', () => {
  beforeEach(() => {
    mockListTickets.mockReset();
  });

  it('PAGE-EN-RETARD · la page demandée avant un changement de filtre ne rejoint pas la nouvelle liste', async () => {
    const result = await openList();
    let answerLate = (_page: ReturnType<typeof pageOf>): void => undefined;
    mockListTickets
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answerLate = resolve;
        }),
      )
      .mockResolvedValueOnce(pageOf('ouvert-1', 1, 1));

    act(() => {
      void result.current.loadMore();
    });
    act(() => {
      result.current.handleStatusFilter('open');
    });
    await waitFor(() => {
      expect(shown(result)).toEqual(['ouvert-1']);
    });
    await act(async () => {
      answerLate(pageOf('tous-2', 2, 2));
      await Promise.resolve();
    });

    expect(shown(result)).toEqual(['ouvert-1']);
    expect(result.current.isLoadingMore).toBe(false);
  });

  it('FILTRE-REFUSE · un filtre dont la première page échoue ne demande pas la deuxième', async () => {
    const result = await openList();
    mockListTickets.mockRejectedValueOnce(new Error('réseau'));
    act(() => {
      result.current.handleStatusFilter('open');
    });
    await waitFor(() => {
      expect(result.current.error).toBe('Something went wrong. Please try again.');
    });
    mockListTickets.mockResolvedValueOnce(pageOf('ouvert-2', 2, 2));
    await act(async () => {
      await result.current.loadMore();
    });

    expect(shown(result)).toEqual([]);
  });

  it('PAGE-REFUSEE · une page suivante en échec le dit et garde les tickets déjà lus', async () => {
    const result = await openList();
    mockListTickets.mockRejectedValueOnce(new Error('réseau'));
    await act(async () => {
      await result.current.loadMore();
    });

    expect(result.current.error).toBe('Something went wrong. Please try again.');
    expect(shown(result)).toEqual(['tous-1']);
  });
});
