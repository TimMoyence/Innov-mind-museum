import type { ReactNode } from 'react';
import type React from 'react';
import { createContext, useCallback, useState, useContext, useEffect } from 'react';
import { router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Sentry from '@sentry/react-native';

import { authService } from '@/features/auth/infrastructure/authApi';
import {
  clearAccessToken,
  getAccessToken,
  authStorage,
  purgeStaleCredentialsOnFreshInstall,
} from '@/features/auth/infrastructure/authTokenStore';
import {
  clearBiometricPreference,
  getBiometricEnabled,
} from '@/features/auth/infrastructure/biometricStore';
import { closeGuestDoor } from '@/features/auth/application/guestDoor';
import {
  enterSession,
  keepTrialFor,
  persistSessionTokens,
  useSession,
} from '@/features/auth/application/session';
import { AUTH_ROUTE } from '@/features/auth/routes';
import { useChatLocalCacheStore } from '@/features/chat/application/chatLocalCache';
import {
  bringUnsentQuestionHome,
  changeHomeDraft,
  forgetOpeningQuestion,
  useOpeningQuestionStore,
} from '@/features/chat/application/openingQuestion';
import { clearConsentAcceptedFlag } from '@/features/chat/application/useAiConsent';
import { clearDailyArtStorage } from '@/features/daily-art/application/logoutCleanup';
import {
  forgetAcceptedPreferences,
  watchSession,
} from '@/features/settings/infrastructure/accountPreference';
import { reportError } from '@/shared/observability/errorReporting';
import {
  runAuthRefresh,
  setAuthRefreshHandler,
  setTokenProvider,
  setUnauthorizedHandler,
} from '@/shared/infrastructure/httpClient';
import {
  bootstrapProfile,
  resetBootstrapProfileGuard,
} from '@/shared/infrastructure/bootstrapProfile';
import { queryClient, resetPersistedCache } from '@/shared/data/queryClient';

import {
  extractUserIdFromToken,
  isAccessTokenExpired,
  isAuthInvalidError,
  isGuestToken,
} from '../domain/authLogic.pure';
import { useAuthAppStateSync } from './useAuthAppStateSync';

const identifySentryUser = (accessToken: string): void => {
  const userId = extractUserIdFromToken(accessToken);
  if (userId) Sentry.setUser({ id: userId });
};

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const bootstrapBreadcrumb = (step: string, data?: Record<string, unknown>): void => {
  try {
    Sentry.addBreadcrumb({
      category: 'auth.bootstrap',
      level: 'info',
      message: step,
      data,
    });
  } catch {}
};

interface SessionData {
  accessToken: string;
  refreshToken: string;
  user: { onboardingCompleted: boolean };
}

interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  isFirstLaunch: boolean | null;
  loginWithSession: (session: SessionData) => Promise<void>;
  markOnboardingComplete: () => Promise<void>;
  logout: () => Promise<void>;
  isBiometricLocked: boolean;
  unlockBiometric: () => void;
}

interface AuthProviderProps {
  children: ReactNode;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return context;
};

const clearPersistedTokens = async (): Promise<void> => {
  await authStorage.clearRefreshToken().catch(() => undefined);
  await authStorage.clearPersistedAccessToken().catch(() => undefined);
  clearAccessToken();
};

const clearPerUserFeatureStorage = async (): Promise<void> => {
  forgetAcceptedPreferences();
  forgetOpeningQuestion();
  const results = await Promise.allSettled([
    useChatLocalCacheStore.getState().clearAll(),
    clearDailyArtStorage(),
    clearConsentAcceptedFlag(),
  ]);
  for (const outcome of results) {
    if (outcome.status === 'rejected') {
      reportError(outcome.reason, { context: 'auth_logout_feature_cleanup' });
    }
  }
};

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const kind = useSession((session) => session.kind);
  const isAuthenticated = kind === 'account';
  const [isBiometricLocked, setIsBiometricLocked] = useState(false);
  const [isFirstLaunch, setIsFirstLaunch] = useState<boolean | null>(null);

  const loginWithSession = useCallback(async (session: SessionData) => {
    const isFromTrial = await keepTrialFor(session.accessToken);
    if (isFromTrial) forgetAcceptedPreferences(true);
    await persistSessionTokens(session.accessToken, session.refreshToken);
    setIsFirstLaunch(!session.user.onboardingCompleted);
    await enterSession(session.accessToken);
    closeGuestDoor();
    if (isFromTrial) {
      resetBootstrapProfileGuard(true);
      void queryClient.invalidateQueries({ queryKey: ['user'] });
    }
    identifySentryUser(session.accessToken);
  }, []);

  const markOnboardingComplete = useCallback(async () => {
    await authService.completeOnboarding();
    setIsFirstLaunch(false);
  }, []);

  useEffect(() => {
    const bootstrap = async (): Promise<void> => {
      const startedAt = Date.now();
      bootstrapBreadcrumb('start');
      try {
        await purgeStaleCredentialsOnFreshInstall();
        const refreshToken = await authStorage.getRefreshToken();
        if (!refreshToken) {
          await clearPersistedTokens();
          useSession.setState({ kind: 'none', isClaimPending: false });
          setIsFirstLaunch(true);
          bootstrapBreadcrumb('no_refresh_token');
          return;
        }

        const cachedAccess = await authStorage.getPersistedAccessToken();
        const isTrial = cachedAccess !== null && isGuestToken(cachedAccess);
        setIsBiometricLocked(!isTrial && (await getBiometricEnabled()));
        if (cachedAccess) {
          await enterSession(cachedAccess);
          identifySentryUser(cachedAccess);
        } else {
          useSession.setState({ kind: 'account', isClaimPending: false });
        }
        setIsFirstLaunch(false);
        bootstrapBreadcrumb(cachedAccess ? 'token_hydrated' : 'token_pending_refresh', {
          duration_ms: Date.now() - startedAt,
          access_expired: cachedAccess ? isAccessTokenExpired(cachedAccess) : true,
        });
      } catch (error) {
        reportError(error, { context: 'auth_bootstrap' });
        useSession.setState({ kind: 'none', isClaimPending: false });
        setIsFirstLaunch(true);
      } finally {
        setIsLoading(false);
        bootstrapBreadcrumb('done', { duration_ms: Date.now() - startedAt });
        try {
          await SplashScreen.hideAsync();
        } catch {}
      }
    };

    void bootstrap();
  }, []);

  useEffect(() => {
    if ((kind === 'account' || kind === 'guest') && !isBiometricLocked) void bootstrapProfile();
  }, [kind, isBiometricLocked]);

  const silentRefresh = useCallback(async (): Promise<string | null> => {
    if (isBiometricLocked) return null;
    const result = await runAuthRefresh();
    return result.kind === 'success' ? result.accessToken : null;
  }, [isBiometricLocked]);

  useAuthAppStateSync(silentRefresh, {
    onForeground: (durationMs) => {
      if (durationMs > 30_000) {
        void queryClient.invalidateQueries({ queryKey: ['user', 'me'] });
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      }
    },
  });

  useEffect(() => {
    setTokenProvider(getAccessToken);

    setAuthRefreshHandler(async () => {
      const isSameSession = watchSession();
      const refreshToken = await authStorage.getRefreshToken();
      if (!refreshToken) {
        return { kind: 'invalid' };
      }

      try {
        const session = await authService.refresh(refreshToken);
        if (!isSameSession()) return { kind: 'transient' };
        await persistSessionTokens(session.accessToken, session.refreshToken);
        if (!isSameSession()) return { kind: 'transient' };
        await enterSession(session.accessToken);
        setIsFirstLaunch(!session.user.onboardingCompleted);
        identifySentryUser(session.accessToken);
        return { kind: 'success', accessToken: session.accessToken };
      } catch (error) {
        if (isSameSession() && isAuthInvalidError(error)) {
          return { kind: 'invalid' };
        }
        return { kind: 'transient' };
      }
    });

    setUnauthorizedHandler(() => {
      const closed = useSession.getState().kind;
      if (closed === 'none' || closed === 'expired') return;
      bringUnsentQuestionHome();
      const { draft } = useOpeningQuestionStore.getState();
      void clearPerUserFeatureStorage();
      if (closed === 'guest') changeHomeDraft(draft);
      void clearPersistedTokens();
      void resetPersistedCache();
      useSession.setState({ kind: closed === 'guest' ? 'none' : 'expired', isClaimPending: false });
      setIsFirstLaunch(null);
      resetBootstrapProfileGuard();
      Sentry.setUser(null);
    });

    return () => {
      setTokenProvider(null);
      setUnauthorizedHandler(null);
      setAuthRefreshHandler(null);
    };
  }, []);

  const unlockBiometric = useCallback(() => {
    setIsBiometricLocked(false);
  }, []);

  const logout = async (): Promise<void> => {
    let refreshToken: string | null = null;
    await clearPerUserFeatureStorage();
    await clearBiometricPreference();
    try {
      refreshToken = await authStorage.getRefreshToken();
      await clearPersistedTokens();
    } catch {}

    await resetPersistedCache();
    useSession.setState({ kind: 'none', isClaimPending: false });
    setIsFirstLaunch(null);
    resetBootstrapProfileGuard();
    Sentry.setUser(null);
    router.replace(AUTH_ROUTE);

    try {
      await authService.logout(refreshToken);
    } catch {}
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isLoading,
        isFirstLaunch,
        loginWithSession,
        markOnboardingComplete,
        logout,
        isBiometricLocked,
        unlockBiometric,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
