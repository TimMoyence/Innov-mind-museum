import type React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AxiosError, AxiosHeaders } from 'axios';

const mockReplace = jest.fn();
const mockRefresh = jest.fn();
const mockKeychain: { refresh: string | null; access: string | null } = {
  refresh: null,
  access: null,
};

jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: () => Promise.resolve(),
  hideAsync: () => Promise.resolve(),
}));

jest.mock('@sentry/react-native', () => ({
  setUser: jest.fn(),
  getClient: jest.fn(() => null),
  captureException: jest.fn(),
  addBreadcrumb: jest.fn(),
}));

jest.mock('@/shared/infrastructure/apiConfig', () => ({
  resolveInitialApiBaseUrl: () => 'https://api.test.com',
}));

jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: {
    refresh: (token: string) => mockRefresh(token),
    logout: () => Promise.resolve({}),
    me: () => new Promise(() => undefined),
  },
}));

jest.mock('@/features/auth/infrastructure/authTokenStore', () => ({
  authStorage: {
    getRefreshToken: () => Promise.resolve(mockKeychain.refresh),
    setRefreshToken: (token: string) => {
      mockKeychain.refresh = token;
      return Promise.resolve();
    },
    clearRefreshToken: () => {
      mockKeychain.refresh = null;
      return Promise.resolve();
    },
    getPersistedAccessToken: () => Promise.resolve(mockKeychain.access),
    setPersistedAccessToken: (token: string) => {
      mockKeychain.access = token;
      return Promise.resolve();
    },
    clearPersistedAccessToken: () => {
      mockKeychain.access = null;
      return Promise.resolve();
    },
  },
  setAccessToken: jest.fn(),
  clearAccessToken: jest.fn(),
  getAccessToken: () => 'jeton-A',
  purgeStaleCredentialsOnFreshInstall: () => Promise.resolve(),
}));

jest.mock('@/features/auth/infrastructure/biometricStore', () => ({
  getBiometricEnabled: () => Promise.resolve(false),
  clearBiometricPreference: () => Promise.resolve(),
}));

jest.mock('@/features/chat/application/chatLocalCache', () => ({
  useChatLocalCacheStore: { getState: () => ({ clearAll: () => Promise.resolve() }) },
}));

jest.mock('@/features/daily-art/application/logoutCleanup', () => ({
  clearDailyArtStorage: () => Promise.resolve(),
}));

import { makeAppError } from '@/__tests__/helpers/factories';
import { AuthProvider, useAuth } from '@/features/auth/application/AuthContext';
import { httpClient, runAuthRefresh } from '@/shared/infrastructure/httpClient';

const sessionOf = (account: string) => ({
  accessToken: `acces-${account}`,
  refreshToken: `renouvellement-${account}`,
  user: { onboardingCompleted: true },
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
);

const signedInAsA = async () => {
  mockKeychain.refresh = 'renouvellement-A';
  mockKeychain.access = 'acces-A';
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => {
    expect(result.current.isAuthenticated).toBe(true);
  });
  return result;
};

const refreshHeld = () => {
  let answer: { resolve: (session: unknown) => void; reject: (error: Error) => void } | undefined;
  mockRefresh.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        answer = { resolve, reject };
      }),
  );
  return {
    accept: (session: unknown) => answer?.resolve(session),
    refuse: () => answer?.reject(makeAppError({ kind: 'Unauthorized', status: 401 })),
  };
};

describe('RENOUVELLEMENT-DECONNEXION-1', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRefresh.mockReset();
  });

  it('RENOUVELLEMENT-DECONNEXION-1 · accepté après la déconnexion, il ne rouvre pas la session', async () => {
    const auth = await signedInAsA();
    const server = refreshHeld();
    const renewal = runAuthRefresh();
    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalledWith('renouvellement-A');
    });

    await act(async () => {
      await auth.current.logout();
      server.accept(sessionOf('A2'));
      await renewal;
    });

    await expect(renewal).resolves.toEqual({ kind: 'transient' });
    expect(auth.current.isAuthenticated).toBe(false);
    expect(mockKeychain).toEqual({ refresh: null, access: null });
  });

  it.each(['accept', 'refuse'] as const)(
    'RENOUVELLEMENT-DECONNEXION-1 · la réponse tardive de A (%s) laisse B connecté avec ses jetons',
    async (outcome) => {
      const auth = await signedInAsA();
      const server = refreshHeld();
      const renewal = runAuthRefresh();
      await waitFor(() => {
        expect(mockRefresh).toHaveBeenCalledTimes(1);
      });

      await act(async () => {
        await auth.current.logout();
        await auth.current.loginWithSession(sessionOf('B'));
        mockReplace.mockClear();
        server[outcome](sessionOf('A2'));
        await renewal;
      });

      expect(auth.current.isAuthenticated).toBe(true);
      expect(mockKeychain).toEqual({ refresh: 'renouvellement-B', access: 'acces-B' });
      expect(mockReplace).not.toHaveBeenCalled();
    },
  );

  it('RENOUVELLEMENT-DECONNEXION-1 · un 401 reçu après la déconnexion ne lance aucun renouvellement', async () => {
    const auth = await signedInAsA();

    await act(async () => {
      await expect(
        httpClient.request({
          url: '/api/auth/me',
          adapter: async (config) => {
            await auth.current.logout();
            await auth.current.loginWithSession(sessionOf('B'));
            throw new AxiosError('refus', undefined, config, undefined, {
              data: {},
              status: 401,
              statusText: '',
              headers: new AxiosHeaders(),
              config,
            });
          },
        }),
      ).rejects.toMatchObject({ kind: 'Unauthorized' });
    });

    expect(mockRefresh).not.toHaveBeenCalled();
    expect(auth.current.isAuthenticated).toBe(true);
  });

  it('RENOUVELLEMENT-DECONNEXION-1 · dans la même session, accepté il garde la session, refusé il la ferme', async () => {
    const auth = await signedInAsA();
    mockRefresh.mockResolvedValueOnce(sessionOf('A2'));
    await act(async () => {
      await expect(runAuthRefresh()).resolves.toEqual({ kind: 'success', accessToken: 'acces-A2' });
    });
    expect(mockKeychain).toEqual({ refresh: 'renouvellement-A2', access: 'acces-A2' });

    mockRefresh.mockRejectedValueOnce(makeAppError({ kind: 'Unauthorized', status: 401 }));
    await act(async () => {
      await expect(runAuthRefresh()).resolves.toEqual({ kind: 'invalid' });
    });
    expect(auth.current.isAuthenticated).toBe(false);
  });
});
