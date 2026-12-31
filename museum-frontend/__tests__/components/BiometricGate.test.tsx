import React from 'react';
import { Text } from 'react-native';
import { render, waitFor, act, screen, fireEvent } from '@testing-library/react-native';

type RefreshResult =
  | { kind: 'success'; accessToken: string }
  | { kind: 'invalid' }
  | { kind: 'transient' };

const mockAuthenticate = jest.fn<Promise<boolean>, []>();
const mockUnlockBiometric = jest.fn();
const mockRunAuthRefresh = jest.fn<Promise<RefreshResult>, []>();
const authState = { locked: true, loading: false };

jest.mock('@/features/auth/application/useBiometricAuth', () => ({
  useBiometricAuth: () => ({
    isAvailable: true,
    isEnabled: true,
    biometricLabel: 'Face ID',
    isChecking: false,
    authenticate: mockAuthenticate,
    enable: jest.fn(),
    disable: jest.fn(),
  }),
}));

jest.mock('@/features/auth/application/AuthContext', () => ({
  useAuth: () => ({
    get isBiometricLocked() {
      return authState.locked;
    },
    isLoading: authState.loading,
    unlockBiometric: mockUnlockBiometric,
  }),
}));

jest.mock('@/features/auth/infrastructure/authSessionService', () => ({
  authSessionService: {
    refresh: () => mockRunAuthRefresh(),
  },
}));

jest.mock('@/shared/ui/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      pageGradient: ['#fff', '#fff'],
      primary: '#000',
      primaryContrast: '#fff',
      textPrimary: '#000',
      textSecondary: '#444',
      error: '#f00',
    },
    isDark: false,
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

import { BiometricGate } from '@/features/auth/ui/BiometricGate';

const TestChild = () => <Text testID="protected-content">protected</Text>;

describe('BiometricGate (P6 — auto-prompt UX)', () => {
  beforeEach(() => {
    mockAuthenticate.mockReset();
    mockUnlockBiometric.mockReset();
    mockRunAuthRefresh.mockReset();
    mockRunAuthRefresh.mockResolvedValue({ kind: 'success', accessToken: 'tok' });
    authState.locked = true;
  });

  describe('when isBiometricLocked = true', () => {
    it('automatically calls authenticate() on mount — no button tap required', async () => {
      mockAuthenticate.mockResolvedValueOnce(true);

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockAuthenticate).toHaveBeenCalledTimes(1);
      });
    });

    it('calls unlockBiometric() when the auto-prompt succeeds', async () => {
      mockAuthenticate.mockResolvedValueOnce(true);

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockUnlockBiometric).toHaveBeenCalledTimes(1);
      });
    });

    it('does not render protected children before unlock succeeds', () => {
      mockAuthenticate.mockReturnValueOnce(new Promise(() => {}));

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      expect(screen.queryByTestId('protected-content')).toBeNull();
    });

    it('shows the manual retry button only after the auto-prompt is rejected', async () => {
      mockAuthenticate.mockResolvedValueOnce(false);

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockAuthenticate).toHaveBeenCalledTimes(1);
      });

      const retry = await screen.findByLabelText('biometric.unlock');
      expect(retry).toBeTruthy();
      expect(mockUnlockBiometric).not.toHaveBeenCalled();
    });

    it('retries via the fallback button when the user taps it', async () => {
      mockAuthenticate.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockAuthenticate).toHaveBeenCalledTimes(1);
      });

      const retry = await screen.findByLabelText('biometric.unlock');
      await act(async () => {
        await Promise.resolve();
        fireEvent.press(retry);
      });

      await waitFor(() => {
        expect(mockAuthenticate).toHaveBeenCalledTimes(2);
      });
      await waitFor(() => {
        expect(mockUnlockBiometric).toHaveBeenCalledTimes(1);
      });
    });

    it('does not loop authenticate() — auto-prompt fires exactly once per locked session', async () => {
      mockAuthenticate.mockResolvedValueOnce(true);

      const { rerender } = render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      rerender(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockAuthenticate).toHaveBeenCalledTimes(1);
      });
    });

    it('re-arms the auto-prompt when the session re-locks (background → re-lock → foreground)', async () => {
      mockAuthenticate.mockResolvedValue(true);

      const { rerender } = render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );
      await waitFor(() => {
        expect(mockAuthenticate).toHaveBeenCalledTimes(1);
      });

      authState.locked = false;
      rerender(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      authState.locked = true;
      rerender(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockAuthenticate).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('preflight refresh (Face ID → backend session validation)', () => {
    it('runs runAuthRefresh exactly once after a successful Face ID prompt', async () => {
      mockAuthenticate.mockResolvedValueOnce(true);

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockRunAuthRefresh).toHaveBeenCalledTimes(1);
      });
    });

    it('skips runAuthRefresh when Face ID fails — no point refreshing if user did not unlock', async () => {
      mockAuthenticate.mockResolvedValueOnce(false);

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockAuthenticate).toHaveBeenCalledTimes(1);
      });
      expect(mockRunAuthRefresh).not.toHaveBeenCalled();
      expect(mockUnlockBiometric).not.toHaveBeenCalled();
    });

    it('still unlocks when refresh returns invalid — unauthorizedHandler navigates to /auth, gate must stop covering the Stack', async () => {
      mockAuthenticate.mockResolvedValueOnce(true);
      mockRunAuthRefresh.mockResolvedValueOnce({ kind: 'invalid' });

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockUnlockBiometric).toHaveBeenCalledTimes(1);
      });
    });

    it('still unlocks when refresh returns transient — offline tolerance, next online request will retry', async () => {
      mockAuthenticate.mockResolvedValueOnce(true);
      mockRunAuthRefresh.mockResolvedValueOnce({ kind: 'transient' });

      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      await waitFor(() => {
        expect(mockUnlockBiometric).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('when isBiometricLocked = false', () => {
    beforeEach(() => {
      authState.locked = false;
    });

    it('FACE-ID-VERROU-3 · rien ne s’ouvre tant que le choix Face ID n’est pas lu', () => {
      authState.loading = true;
      const { rerender } = render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );
      expect(screen.queryAllByTestId('protected-content')).toHaveLength(0);

      authState.loading = false;
      rerender(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );
      expect(screen.queryAllByTestId('protected-content')).toHaveLength(1);
    });

    it('renders children directly without prompting', () => {
      render(
        <BiometricGate>
          <TestChild />
        </BiometricGate>,
      );

      expect(screen.getByTestId('protected-content')).toBeTruthy();
      expect(mockAuthenticate).not.toHaveBeenCalled();
    });
  });
});
