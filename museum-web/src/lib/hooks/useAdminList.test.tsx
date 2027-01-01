import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAdminList } from './useAdminList';
import { ApiError } from '@/lib/api';
import type * as ApiModule from '@/lib/api';

const { apiGet } = vi.hoisted(() => ({ apiGet: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  apiGet,
}));

const requested = () => apiGet.mock.calls.map(([url]) => String(url));

const renderReviews = () =>
  renderHook(
    ({ status }) =>
      useAdminList({ name: 'reviews', filters: { status }, errorFallback: 'liste illisible' }),
    { initialProps: { status: 'pending' } },
  );

describe('useAdminList', () => {
  beforeEach(() => {
    apiGet.mockReset().mockResolvedValue({ data: [{ id: 'avis-1' }], total: 45, totalPages: 3 });
  });

  it('un filtre changé en page 3 ne demande que la première page du nouveau filtre', async () => {
    const { result, rerender } = renderReviews();
    await waitFor(() => {
      expect(result.current.totalPages).toBe(3);
    });
    act(() => {
      result.current.setPage(3);
    });
    rerender({ status: 'approved' });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.page).toBe(1);
    expect(requested()).toEqual([
      '/api/admin/reviews?page=1&limit=20&status=pending',
      '/api/admin/reviews?page=3&limit=20&status=pending',
      '/api/admin/reviews?page=1&limit=20&status=approved',
    ]);
  });

  it('une page vidée ramène à la dernière page qui existe', async () => {
    const { result } = renderReviews();
    await waitFor(() => {
      expect(result.current.totalPages).toBe(3);
    });
    act(() => {
      result.current.setPage(3);
    });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    apiGet.mockResolvedValue({ data: [], total: 40, totalPages: 2 });
    act(() => {
      result.current.refresh();
    });

    await waitFor(() => {
      expect(requested().at(-1)).toBe('/api/admin/reviews?page=2&limit=20&status=pending');
    });
    expect(result.current.page).toBe(2);
  });

  it('une action réussie ferme sa fenêtre et relit la page affichée', async () => {
    const { result } = renderReviews();
    const onSaved = vi.fn();
    await act(() =>
      result.current.mutate({
        request: () => Promise.resolve(),
        onSaved,
        errorFallback: 'action impossible',
      }),
    );

    expect(onSaved).toHaveBeenCalledOnce();
    expect(result.current.saving).toBe(false);
    expect(requested()).toHaveLength(2);
  });

  it.each([
    [new ApiError(409, 'Conflict', 'refus', 'DERNIER_ADMIN'), 'il reste un seul administrateur'],
    [new Error('réseau'), 'action impossible'],
  ])(
    'une action refusée garde sa fenêtre ouverte et dit pourquoi (%s)',
    async (failure, message) => {
      const { result } = renderReviews();
      const onSaved = vi.fn();
      await act(() =>
        result.current.mutate({
          request: () => Promise.reject(failure),
          onSaved,
          errorFallback: 'action impossible',
          refusals: { DERNIER_ADMIN: 'il reste un seul administrateur' },
        }),
      );

      expect(onSaved).not.toHaveBeenCalled();
      expect(result.current.error).toBe(message);
      expect(result.current.saving).toBe(false);
    },
  );
});
