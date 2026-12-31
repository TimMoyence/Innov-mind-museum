import { renderHook } from '@testing-library/react-native';
import { useProtectedRoute } from '@/features/auth/useProtectedRoute';

const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useSegments: jest.fn(() => ['(tabs)']),
}));

jest.mock('@/features/auth/application/AuthContext', () => ({
  useAuth: jest.fn(() => ({ isAuthenticated: false, isLoading: true, isFirstLaunch: null })),
}));

jest.mock('@/features/settings/infrastructure/userProfileStore', () => ({
  useUserProfileStore: jest.fn((selector: (s: { hasSeenOnboarding: boolean }) => unknown) =>
    selector({ hasSeenOnboarding: false }),
  ),
}));

import { useSegments } from 'expo-router';
import { useAuth } from '@/features/auth/application/AuthContext';
import { useSession } from '@/features/auth/application/session';
import { useUserProfileStore } from '@/features/settings/infrastructure/userProfileStore';

const mockedUseSegments = useSegments as jest.Mock;
const mockedUseAuth = useAuth as jest.Mock;
const mockedUseUserProfileStore = useUserProfileStore as unknown as jest.Mock;

describe('useProtectedRoute', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSession.setState({ kind: 'none' });
    mockedUseUserProfileStore.mockImplementation(
      (selector: (s: { hasSeenOnboarding: boolean }) => unknown) =>
        selector({ hasSeenOnboarding: false }),
    );
  });

  it('does not redirect while loading', () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: true,
      isFirstLaunch: false,
    });
    mockedUseSegments.mockReturnValue(['(tabs)']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('does not redirect while isFirstLaunch is null', () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, isFirstLaunch: null });
    mockedUseSegments.mockReturnValue(['(tabs)']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('sends an account whose session expired to the sign-in screen', () => {
    useSession.setState({ kind: 'expired' });
    mockedUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      isFirstLaunch: false,
    });
    mockedUseSegments.mockReturnValue(['(tabs)']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).toHaveBeenCalledWith('/auth');
  });

  it('redirects to HOME_ROUTE when authenticated and on auth screen (onboarding complete)', () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      isFirstLaunch: false,
    });
    mockedUseSegments.mockReturnValue(['auth']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  });

  it('redirects to onboarding when authenticated, on auth screen, and first launch', () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, isFirstLaunch: true });
    mockedUseSegments.mockReturnValue(['auth']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).toHaveBeenCalledWith('/(stack)/onboarding');
  });

  it('does not redirect when authenticated and not on auth screen (onboarding complete)', () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      isFirstLaunch: false,
    });
    mockedUseSegments.mockReturnValue(['(tabs)']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('redirects to onboarding when authenticated, first launch, not on onboarding', () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, isFirstLaunch: true });
    mockedUseSegments.mockReturnValue(['(tabs)']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).toHaveBeenCalledWith('/(stack)/onboarding');
  });

  it('does not redirect when on onboarding screen during first launch', () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, isFirstLaunch: true });
    mockedUseSegments.mockReturnValue(['(stack)', 'onboarding']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('skips onboarding redirect when hasSeenOnboarding is true (offline-complete case)', () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, isFirstLaunch: true });
    mockedUseSegments.mockReturnValue(['(tabs)']);
    mockedUseUserProfileStore.mockImplementation(
      (selector: (s: { hasSeenOnboarding: boolean }) => unknown) =>
        selector({ hasSeenOnboarding: true }),
    );

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('redirects to HOME_ROUTE from auth screen when isFirstLaunch but hasSeenOnboarding', () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, isFirstLaunch: true });
    mockedUseSegments.mockReturnValue(['auth']);
    mockedUseUserProfileStore.mockImplementation(
      (selector: (s: { hasSeenOnboarding: boolean }) => unknown) =>
        selector({ hasSeenOnboarding: true }),
    );

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  });

  it.each(['reset-password', 'verify-email', 'confirm-email-change'])(
    'lets a signed-out visitor open the %s link from their email',
    (screen) => {
      mockedUseAuth.mockReturnValue({
        isAuthenticated: false,
        isLoading: false,
        isFirstLaunch: false,
      });
      mockedUseSegments.mockReturnValue(['(stack)', screen]);

      renderHook(() => {
        useProtectedRoute();
      });

      expect(mockReplace).not.toHaveBeenCalled();
    },
  );

  it('lets a fresh registrant open the verify-email link before onboarding', () => {
    mockedUseAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, isFirstLaunch: true });
    mockedUseSegments.mockReturnValue(['(stack)', 'verify-email']);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('APP-RETOUR-3 · conditions, confidentialité et présentation se lisent déconnecté', () => {
    const goesTo = (page: string, isFirstLaunch: boolean | null) => {
      mockReplace.mockClear();
      mockedUseAuth.mockReturnValue({ isAuthenticated: false, isLoading: false, isFirstLaunch });
      mockedUseSegments.mockReturnValue(['(stack)', page]);
      renderHook(() => {
        useProtectedRoute();
      });
      return mockReplace.mock.calls.flat();
    };

    const publicPages = ['terms', 'privacy', 'onboarding'];
    expect(publicPages.map((page) => goesTo(page, true))).toEqual([[], [], []]);
    expect(goesTo('settings', false)).toEqual([]);
    expect(goesTo('chat', false)).toEqual(['/(tabs)/home']);
    expect(goesTo('tickets', null)).toEqual(['/auth']);
  });

  it('LIEN-FROID-1 · déconnecté, l’app attend l’adresse du lien avant de rediriger', () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      isFirstLaunch: true,
    });
    mockedUseSegments.mockReturnValue([]);
    const { rerender } = renderHook(() => {
      useProtectedRoute();
    });
    expect(mockReplace).not.toHaveBeenCalled();

    mockedUseSegments.mockReturnValue(['(stack)', 'verify-email']);
    rerender({});
    expect(mockReplace).not.toHaveBeenCalled();

    mockedUseSegments.mockReturnValue(['(stack)', 'change-email']);
    rerender({});
    expect(mockReplace).toHaveBeenCalledWith('/auth');
  });

  it.each([
    'change-email',
    'change-password',
    'create-ticket',
    'reviews',
    'ticket-detail',
    'tickets',
  ])('asks for an account on %s', (page) => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      isFirstLaunch: false,
    });
    mockedUseSegments.mockReturnValue(['(stack)', page]);

    renderHook(() => {
      useProtectedRoute();
    });

    expect(mockReplace).toHaveBeenCalledWith('/auth');
  });
});
