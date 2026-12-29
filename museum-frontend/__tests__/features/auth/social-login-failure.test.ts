import { act } from '@testing-library/react-native';

const mockCaptureException = jest.fn();
const mockSignInWithApple = jest.fn();
const mockSignInWithGoogle = jest.fn();

jest.mock('@sentry/react-native', () => ({
  captureException: (...args: unknown[]) => mockCaptureException(...args),
  getClient: () => ({}),
}));

jest.mock('@/features/auth/infrastructure/socialAuthProviders', () => ({
  signInWithApple: () => mockSignInWithApple(),
  signInWithGoogle: () => mockSignInWithGoogle(),
  isAppleSignInAvailable: () => Promise.resolve(true),
}));

jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: { requestSocialNonce: () => Promise.resolve({ nonce: 'nonce' }) },
}));

import { renderHookWithQueryClient } from '@/__tests__/helpers/data/renderWithQueryClient';
import { useSocialLogin } from '@/features/auth/application/useSocialLogin';
import { reportError } from '@/shared/observability/errorReporting';
import { createAppError, type AppError } from '@/shared/types/AppError';

const appleError = (code: string, message: string) => Object.assign(new Error(message), { code });

const googleCancelled = () =>
  createAppError({
    kind: 'SocialAuth',
    code: 'google_cancelled',
    message: 'Google Sign-In was cancelled',
  });

const socialError = (code: string) => createAppError({ kind: 'SocialAuth', code, message: code });

const mountLogin = async () => {
  const { result } = renderHookWithQueryClient(() =>
    useSocialLogin({ loginWithSession: jest.fn() }),
  );
  await act(async () => {
    await Promise.resolve();
  });
  const press = async (provider: 'apple' | 'google') => {
    let outcome: unknown = 'en cours';
    await act(async () => {
      const { handleAppleSignIn, handleGoogleSignIn } = result.current;
      outcome = await (provider === 'apple' ? handleAppleSignIn() : handleGoogleSignIn()).catch(
        (error: unknown) => error,
      );
      await new Promise((settled) => setTimeout(settled, 0));
    });
    return outcome;
  };
  return { result, press };
};

describe('CONNEXION-SOCIALE-1', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('CONNEXION-SOCIALE-1 · annuler ne rejette rien, n’affiche rien et n’alerte pas', async () => {
    mockSignInWithGoogle.mockRejectedValue(googleCancelled());
    mockSignInWithApple.mockRejectedValue(
      appleError('ERR_REQUEST_CANCELED', 'The user canceled the authorization attempt'),
    );
    const { result, press } = await mountLogin();

    expect(await press('google')).toBeUndefined();
    expect(await press('apple')).toBeUndefined();

    expect(result.current.errorMessage).toBeNull();
    expect(result.current.isSocialLoading).toBe(false);
    expect(mockCaptureException).not.toHaveBeenCalled();
  });

  it.each([
    [
      'apple' as const,
      appleError('ERR_REQUEST_UNKNOWN', 'The authorization attempt failed for an unknown reason'),
      'Something went wrong. Please try again.',
    ],
    [
      'apple' as const,
      socialError('apple_no_identity_token'),
      'Apple sign-in was interrupted. Please try again.',
    ],
    ['google' as const, socialError('google_unknown'), 'Sign-in failed. Please try again.'],
    ['google' as const, socialError('browser_unavailable'), 'Sign-in failed. Please try again.'],
  ])(
    'CONNEXION-SOCIALE-1 · %s, un échec s’affiche sans rejet : %p',
    async (provider, error, shown) => {
      mockSignInWithApple.mockRejectedValue(error);
      mockSignInWithGoogle.mockRejectedValue(error);
      const { result, press } = await mountLogin();

      expect(await press(provider)).toBeUndefined();

      expect(result.current.errorMessage).toBe(shown);
      expect(mockCaptureException).toHaveBeenCalledTimes(1);
      expect(mockCaptureException).toHaveBeenCalledWith(error, expect.anything());
    },
  );

  it('CONNEXION-SOCIALE-1 · un serveur injoignable ne part qu’une fois', async () => {
    mockSignInWithGoogle.mockImplementation(() => {
      const offline = createAppError({ kind: 'Network', message: 'Network unavailable' });
      reportError(offline);
      return Promise.reject(offline);
    });
    const { result, press } = await mountLogin();

    expect(await press('google')).toBeUndefined();

    expect(result.current.errorMessage).toBe(
      'Network unavailable. Check your connection and try again.',
    );
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
  });

  it.each<[AppError, string]>([
    [
      { kind: 'Forbidden', code: 'ACCOUNT_SUSPENDED', message: 'suspended', status: 403 },
      'Your account has been suspended. Contact support.',
    ],
    [
      { kind: 'Unauthorized', message: 'Authentication required', status: 401 },
      'Session expired. Please log in again.',
    ],
  ])(
    'CONNEXION-SOCIALE-1 · un refus du serveur s’affiche sans alerter : %p',
    async (refusal, shown) => {
      mockSignInWithApple.mockRejectedValue(createAppError(refusal));
      const { result, press } = await mountLogin();

      expect(await press('apple')).toBeUndefined();

      expect(result.current.errorMessage).toBe(shown);
      expect(mockCaptureException).not.toHaveBeenCalled();
    },
  );

  it('CONNEXION-SOCIALE-1 · annuler Google laisse affiché l’échec Apple précédent', async () => {
    mockSignInWithApple.mockRejectedValue(socialError('apple_no_identity_token'));
    mockSignInWithGoogle.mockRejectedValue(googleCancelled());
    const { result, press } = await mountLogin();

    await press('apple');
    expect(await press('google')).toBeUndefined();

    expect(result.current.errorMessage).toBe('Apple sign-in was interrupted. Please try again.');
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
  });
});
