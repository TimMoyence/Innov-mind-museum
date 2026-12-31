import { act, renderHook, waitFor } from '@testing-library/react-native';

import { makeAppError, makeQueuedMessage } from '@/__tests__/helpers/factories';

const mockPostMessage = jest.fn();
const mockGetSession = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    postMessage: (message: unknown) => mockPostMessage(message) as unknown,
    getSession: () => mockGetSession() as unknown,
  },
}));

const mockPosition = jest.fn();
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: () => Promise.resolve({ status: 'granted' }),
  getCurrentPositionAsync: () => mockPosition() as unknown,
  Accuracy: { Balanced: 3 },
  PermissionStatus: { GRANTED: 'granted' },
}));

import { OfflineQueue } from '@/features/chat/application/offlineQueue';
import { useOfflineSync } from '@/features/chat/application/useOfflineSync';
import { useLocation } from '@/features/museum/application/useLocation';
import { locationCache } from '@/features/museum/infrastructure/locationCache';
import { forgetAcceptedPreferences } from '@/features/settings/infrastructure/accountPreference';

const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

describe('DECONNEXION-1 · un travail lancé avant la fin de session', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('un message de A en attente de renvoi ne part pas avec la session de B', async () => {
    jest.useFakeTimers();
    mockPostMessage.mockRejectedValue(makeAppError({ kind: 'Network', status: 0 }));
    const ofB = makeQueuedMessage({ text: 'de B' });
    let queue = [makeQueuedMessage({ text: 'secret de A' })];
    const setMessages = jest.fn();
    renderHook(() =>
      useOfflineSync({
        sessionId: 's-A',
        isConnected: true,
        isSending: false,
        museumMode: true,
        guideLevel: 'beginner',
        locale: 'fr-FR',
        peek: () => queue[0],
        isQueued: () => false,
        dequeue: () => queue.shift(),
        setMessages,
      }),
    );
    await act(() => jest.advanceTimersByTimeAsync(0));
    expect(mockPostMessage).toHaveBeenCalledTimes(1);

    queue = [ofB];
    forgetAcceptedPreferences();
    await act(() => jest.advanceTimersByTimeAsync(20_000));

    expect(mockPostMessage).toHaveBeenCalledTimes(1);
    expect(mockGetSession).not.toHaveBeenCalled();
    expect(setMessages).not.toHaveBeenCalled();
    expect(queue).toEqual([ofB]);
  });

  it('une position reçue après la fin de session n’est pas gardée', async () => {
    const gps = deferred<{ coords: { latitude: number; longitude: number } }>();
    mockPosition.mockReturnValue(gps.promise);
    const { result } = renderHook(() => useLocation());
    await waitFor(() => {
      expect(mockPosition).toHaveBeenCalled();
    });

    forgetAcceptedPreferences();
    gps.resolve({ coords: { latitude: 44.84, longitude: -0.58 } });
    await waitFor(() => {
      expect(result.current.precision).toBe('fresh');
    });

    expect(locationCache.known()).toBeNull();
    expect(await locationCache.load()).toBeNull();
  });

  it('effacée avant d’être lue, la file rend ses photos', async () => {
    const stored = deferred<string>();
    const onEvict = jest.fn();
    const queue = new OfflineQueue({
      storage: { getItem: () => stored.promise, setItem: () => Promise.resolve() },
      onEvict,
    });
    const reading = queue.hydrate();
    queue.clear();
    const ofA = makeQueuedMessage({ imageUri: 'file:///docs/img-a.jpg' });
    stored.resolve(JSON.stringify([ofA]));
    await reading;

    expect(onEvict).toHaveBeenLastCalledWith([ofA]);
    expect(queue.getAll().length).toBe(0);
  });
});
