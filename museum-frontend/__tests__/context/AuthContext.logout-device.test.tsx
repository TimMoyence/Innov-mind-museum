import type { ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockFiles = new Set<string>();
const mockCopy = jest.fn();
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  getInfoAsync: (uri: string) => Promise.resolve({ exists: mockFiles.has(uri) }),
  makeDirectoryAsync: () => Promise.resolve(),
  readDirectoryAsync: () => Promise.resolve([]),
  copyAsync: async ({ to }: { to: string }) => {
    await mockCopy();
    mockFiles.add(to);
  },
  deleteAsync: (uri: string) => {
    mockFiles.delete(uri);
    return Promise.resolve();
  },
}));

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: () => Promise.resolve(),
  hideAsync: () => Promise.resolve(),
}));
jest.mock('@sentry/react-native', () => ({
  setUser: jest.fn(),
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
}));

const mockLogoutApi = jest.fn();
jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: {
    me: () => new Promise(() => undefined),
    logout: () => mockLogoutApi(),
  },
}));

jest.mock('@/features/auth/infrastructure/authTokenStore', () => ({
  authStorage: {
    getRefreshToken: () => Promise.resolve('refresh'),
    setRefreshToken: () => Promise.resolve(),
    clearRefreshToken: () => Promise.resolve(),
    getPersistedAccessToken: () => Promise.resolve(null),
    setPersistedAccessToken: () => Promise.resolve(),
    clearPersistedAccessToken: () => Promise.resolve(),
  },
  setAccessToken: jest.fn(),
  clearAccessToken: jest.fn(),
  getAccessToken: () => '',
  purgeStaleCredentialsOnFreshInstall: () => Promise.resolve(),
}));

jest.mock('@/features/auth/infrastructure/biometricStore', () => ({
  getBiometricEnabled: () => Promise.resolve(false),
  clearBiometricPreference: () => Promise.resolve(),
}));

let mockRefuseSession: (() => void) | null = null;
jest.mock('@/shared/infrastructure/httpClient', () => ({
  setAuthRefreshHandler: jest.fn(),
  setTokenProvider: jest.fn(),
  setUnauthorizedHandler: (handler: (() => void) | null) => {
    mockRefuseSession = handler;
  },
  runAuthRefresh: () => Promise.resolve({ kind: 'transient' }),
}));

import { AuthProvider, useAuth } from '@/features/auth/application/AuthContext';
import { OfflineQueueProvider, useOfflineQueue } from '@/features/chat/application/useOfflineQueue';
import { locationCache } from '@/features/museum/infrastructure/locationCache';
import { mapCameraCache } from '@/features/museum/infrastructure/mapCameraCache';

const wrapper = ({ children }: { children: ReactNode }) => (
  <OfflineQueueProvider>
    <AuthProvider>{children}</AuthProvider>
  </OfflineQueueProvider>
);

const openApp = async () => {
  const app = renderHook(() => ({ auth: useAuth(), queue: useOfflineQueue() }), { wrapper });
  await waitFor(() => {
    expect(app.result.current.auth.isAuthenticated).toBe(true);
  });
  return app;
};

type App = Awaited<ReturnType<typeof openApp>>;

const leaveTraces = async (app: App): Promise<void> => {
  await act(async () => {
    await app.result.current.queue.enqueue({
      sessionId: 's-A',
      text: 'secret de A',
      imageUri: 'file:///tmp/a.jpg',
    });
    await locationCache.save({ latitude: 44.84, longitude: -0.58 });
    mapCameraCache.save({ centerLng: -0.58, centerLat: 44.84, zoom: 14 });
    await new Promise((resolve) => setTimeout(resolve, 1050));
  });
  expect(app.result.current.queue.pendingCount).toBe(1);
  expect(mockFiles.size).toBe(1);
  expect(await mapCameraCache.load()).not.toBeNull();
};

const expectNothingLeft = async (app: App): Promise<void> => {
  await waitFor(async () => {
    expect(mockFiles.size).toBe(0);
    expect(await locationCache.load()).toBeNull();
    expect(await mapCameraCache.load()).toBeNull();
  });
  expect(app.result.current.queue.pendingMessages).toEqual([]);
  expect(locationCache.known()).toBeNull();
  expect(
    JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys())),
  ).not.toContain('secret de A');
  app.unmount();
  const reopened = await openApp();
  expect(reopened.result.current.queue.pendingCount).toBe(0);
  reopened.unmount();
};

describe('DECONNEXION-1 · rien d’un compte ne passe au suivant', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockFiles.clear();
    mockCopy.mockReset().mockResolvedValue(undefined);
    mockLogoutApi.mockReset().mockResolvedValue({});
  });

  it('déconnexion voulue', async () => {
    const app = await openApp();
    await leaveTraces(app);
    await act(() => app.result.current.auth.logout());
    await expectNothingLeft(app);
  });

  it('session refusée par le serveur', async () => {
    const app = await openApp();
    await leaveTraces(app);
    await act(async () => {
      mockRefuseSession?.();
      await Promise.resolve();
    });
    expect(app.result.current.auth.isAuthenticated).toBe(false);
    await expectNothingLeft(app);
  });

  it('déconnexion hors ligne', async () => {
    mockLogoutApi.mockRejectedValue(new Error('hors ligne'));
    const app = await openApp();
    await leaveTraces(app);
    await act(() => app.result.current.auth.logout());
    await expectNothingLeft(app);
  });

  it('photo encore en copie pendant la déconnexion', async () => {
    let finishCopy: () => void = () => undefined;
    mockCopy.mockReturnValue(
      new Promise<void>((resolve) => {
        finishCopy = resolve;
      }),
    );
    const app = await openApp();
    let sending: Promise<unknown> = Promise.resolve();
    act(() => {
      sending = app.result.current.queue.enqueue({
        sessionId: 's-A',
        text: 'secret de A',
        imageUri: 'file:///tmp/a.jpg',
      });
    });
    await waitFor(() => {
      expect(mockCopy).toHaveBeenCalled();
    });
    await act(() => app.result.current.auth.logout());
    await act(async () => {
      finishCopy();
      await sending;
    });
    await expectNothingLeft(app);
  });
});
