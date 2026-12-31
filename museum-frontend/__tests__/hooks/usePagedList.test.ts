import '../helpers/test-utils';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { usePagedList } from '@/shared/data/usePagedList';

const pageOf = (row: string, page: number, totalPages: number) => ({
  data: [row],
  page,
  totalPages,
});
type Fetch = jest.Mock<Promise<ReturnType<typeof pageOf>>, [number]>;
const readingName = (_error: unknown, reading: string) => reading;

const open = async (fetchPage: Fetch) => {
  const hook = renderHook(
    ({ fetch }: { fetch: Fetch }) => usePagedList<string>(fetch, readingName),
    { initialProps: { fetch: fetchPage } },
  );
  await waitFor(() => {
    expect(hook.result.current.reading).toBeNull();
  });
  return hook;
};

describe('usePagedList', () => {
  it('ajoute chaque page à la suite, puis s’arrête à la dernière', async () => {
    const fetchPage: Fetch = jest.fn((page) =>
      Promise.resolve(pageOf(`p${String(page)}`, page, 2)),
    );
    const { result } = await open(fetchPage);
    expect(result.current.hasMore).toBe(true);

    await act(() => result.current.loadMore());
    await act(() => result.current.loadMore());

    expect(result.current.rows).toEqual(['p1', 'p2']);
    expect(result.current.hasMore).toBe(false);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('une relecture remplace les lignes', async () => {
    const fetchPage: Fetch = jest
      .fn()
      .mockResolvedValueOnce(pageOf('avant', 1, 1))
      .mockResolvedValueOnce(pageOf('après', 1, 1));
    const { result } = await open(fetchPage);

    await act(() => result.current.refresh());

    expect(result.current.rows).toEqual(['après']);
  });

  it('SOURCE-EN-ECHEC · une nouvelle source qui échoue ne garde ni les lignes ni la page suivante de l’ancienne', async () => {
    const { result, rerender } = await open(jest.fn().mockResolvedValue(pageOf('ancien', 1, 2)));
    const failing: Fetch = jest.fn().mockRejectedValue(new Error('réseau'));

    rerender({ fetch: failing });
    await waitFor(() => {
      expect(result.current.error).toBe('first');
    });
    await act(() => result.current.loadMore());

    expect(result.current.rows).toEqual([]);
    expect(result.current.hasMore).toBe(false);
    expect(failing.mock.calls).toEqual([[1]]);
  });

  it('l’erreur nomme la lecture en échec, et réessayer reprend à la page manquante', async () => {
    const fetchPage: Fetch = jest
      .fn()
      .mockResolvedValueOnce(pageOf('p1', 1, 2))
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValueOnce(pageOf('p2', 2, 2));
    const { result } = await open(fetchPage);

    await act(() => result.current.loadMore());
    expect(result.current.error).toBe('next');
    expect(result.current.rows).toEqual(['p1']);

    await act(() => result.current.retry());
    expect(result.current.error).toBeNull();
    expect(result.current.rows).toEqual(['p1', 'p2']);
  });

  it('une erreur fermée laisse les lignes en place', async () => {
    const fetchPage: Fetch = jest
      .fn()
      .mockResolvedValueOnce(pageOf('p1', 1, 2))
      .mockRejectedValueOnce(new Error('réseau'));
    const { result } = await open(fetchPage);
    await act(() => result.current.loadMore());

    act(() => {
      result.current.dismissError();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.rows).toEqual(['p1']);
  });

  it('réessayer après une première page en échec la redemande', async () => {
    const fetchPage: Fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValueOnce(pageOf('p1', 1, 1));
    const { result } = await open(fetchPage);

    await act(() => result.current.retry());

    expect(result.current.rows).toEqual(['p1']);
    expect(fetchPage.mock.calls).toEqual([[1], [1]]);
  });
});
