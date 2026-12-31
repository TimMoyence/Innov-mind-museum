import { useEffect } from 'react';
import { useRouter, useSegments } from 'expo-router';

import { useAuth } from '@/features/auth/application/AuthContext';
import { useSession, type SessionKind } from '@/features/auth/application/session';
import { useUserProfileStore } from '@/features/settings/infrastructure/userProfileStore';
import { AUTH_ROUTE, HOME_ROUTE, ONBOARDING_ROUTE } from './routes';

const MAGIC_LINK_SCREENS = new Set(['reset-password', 'verify-email', 'confirm-email-change']);
const PUBLIC_SCREENS = new Set(['terms', 'privacy', 'onboarding']);
const ACCOUNT_SCREENS = new Set([
  'change-email',
  'change-password',
  'create-ticket',
  'reviews',
  'ticket-detail',
  'tickets',
]);

const wayOutWithoutAccount = (
  kind: SessionKind,
  stackScreen: string,
): typeof AUTH_ROUTE | typeof HOME_ROUTE | null => {
  if (PUBLIC_SCREENS.has(stackScreen)) return null;
  if (kind === 'expired' || ACCOUNT_SCREENS.has(stackScreen)) return AUTH_ROUTE;
  return kind === 'none' && stackScreen === 'chat' ? HOME_ROUTE : null;
};

const wayInWithAccount = (
  isAuthRoute: boolean,
  stackScreen: string,
  needsOnboarding: boolean,
): typeof HOME_ROUTE | typeof ONBOARDING_ROUTE | null => {
  if (needsOnboarding && stackScreen !== 'onboarding') return ONBOARDING_ROUTE;
  return isAuthRoute ? HOME_ROUTE : null;
};

const stackScreenOf = ([root, screen = '']: string[]): string => (root === '(stack)' ? screen : '');

export const useProtectedRoute = (): void => {
  const { isAuthenticated, isLoading, isFirstLaunch } = useAuth();
  const sessionKind = useSession(({ kind }) => kind);
  const hasSeenOnboarding = useUserProfileStore((s) => s.hasSeenOnboarding);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const currentRoot = segments.at(0);
    if (isLoading || !currentRoot) {
      return;
    }

    const isAuthRoute = currentRoot === 'auth';
    const stackScreen = stackScreenOf(segments);
    if (MAGIC_LINK_SCREENS.has(stackScreen)) return;

    if (!isAuthenticated) {
      const wayOut = isAuthRoute ? null : wayOutWithoutAccount(sessionKind, stackScreen);
      if (wayOut) router.replace(wayOut);
      return;
    }

    if (isFirstLaunch === null) return;
    const wayIn = wayInWithAccount(isAuthRoute, stackScreen, isFirstLaunch && !hasSeenOnboarding);
    if (wayIn) router.replace(wayIn);
  }, [isAuthenticated, isLoading, isFirstLaunch, sessionKind, hasSeenOnboarding, router, segments]);
};
