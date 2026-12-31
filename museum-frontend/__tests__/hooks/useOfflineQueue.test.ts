import { renderHook, act } from '@testing-library/react-native';
import { OfflineQueueProvider, useOfflineQueue } from '@/features/chat/application/useOfflineQueue';

const fakeStore: Record<string, string> = {};
jest.mock('@/shared/infrastructure/storage', () => ({
  storage: {
    getItem: jest.fn((key: string) => fakeStore[key] ?? null),
    setItem: jest.fn((key: string, value: string) => {
      fakeStore[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      Reflect.deleteProperty(fakeStore, key);
    }),
  },
}));

let mockIsConnected = true;
jest.mock('@/shared/infrastructure/connectivity/useConnectivity', () => ({
  useConnectivity: () => ({ isConnected: mockIsConnected }),
}));

const mockPersistOfflineImage = jest.fn((uri: string) => Promise.resolve(`persistent://${uri}`));
const mockCleanupOfflineImage = jest.fn();
const mockCleanupOfflineImages = jest.fn();

jest.mock('@/features/chat/application/offlineImageStorage', () => ({
  purgeViewedPhotos: jest.fn(),
  persistOfflineImage: (...args: unknown[]) => mockPersistOfflineImage(...(args as [string])),
  cleanupOfflineImage: (...args: unknown[]) => mockCleanupOfflineImage(...(args as [string])),
  cleanupOfflineImages: (...args: unknown[]) => mockCleanupOfflineImages(...(args as [string[]])),
}));

describe('useOfflineQueue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsConnected = true;
    mockPersistOfflineImage.mockImplementation((uri: string) =>
      Promise.resolve(`persistent://${uri}`),
    );
    for (const key of Object.keys(fakeStore)) Reflect.deleteProperty(fakeStore, key);
  });

  it('calls hydrate on mount', () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    expect(result.current.pendingCount).toBe(0);
    expect(result.current.pendingMessages).toEqual([]);
  });

  it('enqueue adds a message and increments pendingCount', async () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    await act(async () => {
      await result.current.enqueue({ sessionId: 's1', text: 'hello' });
    });

    expect(result.current.pendingCount).toBe(1);
    expect(result.current.pendingMessages[0]).toMatchObject({
      sessionId: 's1',
      text: 'hello',
    });
  });

  it('dequeue removes a message and decrements pendingCount', async () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    await act(async () => {
      await result.current.enqueue({ sessionId: 's1', text: 'first' });
      await result.current.enqueue({ sessionId: 's1', text: 'second' });
    });

    expect(result.current.pendingCount).toBe(2);

    act(() => {
      result.current.dequeue();
    });

    expect(result.current.pendingCount).toBe(1);
    expect(result.current.pendingMessages[0]).toMatchObject({ text: 'second' });
  });

  it('isQueued follows the queue at the time of the call', async () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });
    let id = '';
    await act(async () => {
      id = (await result.current.enqueue({ sessionId: 's1', text: 'waiting' }))?.id ?? '';
    });
    const { isQueued, dequeue } = result.current;

    expect(isQueued(id)).toBe(true);
    expect(isQueued('unknown')).toBe(false);
    act(() => {
      dequeue();
    });
    expect(isQueued(id)).toBe(false);
  });

  it('isOffline reflects useConnectivity', () => {
    mockIsConnected = false;
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });
    expect(result.current.isOffline).toBe(true);
  });

  it('empty queue has pendingCount=0 and isEmpty-equivalent state', () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    expect(result.current.pendingCount).toBe(0);
    expect(result.current.pendingMessages).toEqual([]);
  });

  it('enqueue with imageUri persists the image before storing', async () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    await act(async () => {
      await result.current.enqueue({
        sessionId: 's1',
        text: 'photo',
        imageUri: 'file:///tmp/photo.jpg',
      });
    });

    expect(mockPersistOfflineImage).toHaveBeenCalledWith('file:///tmp/photo.jpg');
    expect(result.current.pendingMessages[0]).toMatchObject({
      imageUri: 'persistent://file:///tmp/photo.jpg',
    });
  });

  it('enqueue without imageUri does not call persistOfflineImage', async () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    await act(async () => {
      await result.current.enqueue({ sessionId: 's1', text: 'no image' });
    });

    expect(mockPersistOfflineImage).not.toHaveBeenCalled();
  });

  it('enqueue still succeeds if image persistence fails', async () => {
    mockPersistOfflineImage.mockRejectedValue(new Error('disk full'));

    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    await act(async () => {
      await result.current.enqueue({
        sessionId: 's1',
        text: 'fallback',
        imageUri: 'file:///tmp/photo.jpg',
      });
    });

    expect(result.current.pendingCount).toBe(1);
    expect(result.current.pendingMessages[0]?.imageUri).toBeUndefined();
  });

  it('dequeue cleans up the persisted image', async () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    await act(async () => {
      await result.current.enqueue({
        sessionId: 's1',
        text: 'photo',
        imageUri: 'file:///tmp/photo.jpg',
      });
    });

    act(() => {
      result.current.dequeue();
    });

    expect(mockCleanupOfflineImage).toHaveBeenCalledWith('persistent://file:///tmp/photo.jpg');
  });

  it('remove cleans up the persisted image', async () => {
    const { result } = renderHook(() => useOfflineQueue(), { wrapper: OfflineQueueProvider });

    let messageId = '';
    await act(async () => {
      const entry = await result.current.enqueue({
        sessionId: 's1',
        text: 'photo',
        imageUri: 'file:///tmp/photo.jpg',
      });
      messageId = entry?.id ?? '';
    });

    act(() => {
      result.current.remove(messageId);
    });

    expect(mockCleanupOfflineImage).toHaveBeenCalledWith('persistent://file:///tmp/photo.jpg');
  });
});
