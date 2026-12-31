import { useEffect } from 'react';
import { useRouter, useSegments } from 'expo-router';

import { useAuth } from '@/features/auth/application/AuthContext';
import { useUserProfileStore } from '@/features/settings/infrastructure/userProfileStore';
import { AUTH_ROUTE, HOME_ROUTE, ONBOARDING_ROUTE } from './routes';

const MAGIC_LINK_SCREENS = new Set(['reset-password', 'verify-email', 'confirm-email-change']);
const PUBLIC_SCREENS = new Set(['terms', 'privacy', 'onboarding']);

export const useProtectedRoute = (): void => {
  const { isAuthenticated, isLoading, isFirstLaunch } = useAuth();
  const hasSeenOnboarding = useUserProfileStore((s) => s.hasSeenOnboarding);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const currentRoot = segments.at(0);
    if (isLoading || !currentRoot) {
      return;
    }

    const isAuthRoute = currentRoot === 'auth';
    const segmentParts = segments as string[];
    const stackScreen = currentRoot === '(stack)' ? (segmentParts[1] ?? '') : '';
    const isOnboardingRoute = stackScreen === 'onboarding';

    if (MAGIC_LINK_SCREENS.has(stackScreen)) {
      return;
    }

    if (!isAuthenticated) {
      if (!isAuthRoute && !PUBLIC_SCREENS.has(stackScreen)) {
        router.replace(AUTH_ROUTE);
      }
      return;
    }

    if (isFirstLaunch === null) {
      return;
    }

    if (isAuthRoute) {
      if (isFirstLaunch && !hasSeenOnboarding) {
        router.replace(ONBOARDING_ROUTE);
      } else {
        router.replace(HOME_ROUTE);
      }
      return;
    }

    if (isFirstLaunch && !hasSeenOnboarding && !isOnboardingRoute) {
      router.replace(ONBOARDING_ROUTE);
    }
  }, [isAuthenticated, isLoading, isFirstLaunch, hasSeenOnboarding, router, segments]);
};
