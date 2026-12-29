import '@/__tests__/helpers/test-utils';
import { act, renderHook } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

const mockCalls: string[] = [];
const mockDeleteAccount = jest.fn();

jest.mock('@/features/auth/application/AuthContext', () => ({
  useAuth: () => ({
    logout: () => {
      mockCalls.push('logout');
      return Promise.resolve();
    },
    setIsAuthenticated: jest.fn(),
  }),
}));

jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: {
    deleteAccount: () => {
      mockCalls.push('deleteAccount');
      return mockDeleteAccount();
    },
  },
}));

import { makeAppError } from '@/__tests__/helpers/factories';
import { useSettingsActions } from '@/features/settings/application/useSettingsActions';

const answerConfirmation = async (style: AlertButton['style']) => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const { result } = renderHook(() => useSettingsActions());
  act(() => {
    result.current.onDeleteAccount();
  });
  const buttons = alert.mock.calls[0]?.[2] ?? [];
  await act(async () => {
    buttons.find((button) => button.style === style)?.onPress?.();
    await new Promise((settled) => setTimeout(settled, 0));
  });
  return { alert, result };
};

describe('SUPPRESSION-COMPTE-1', () => {
  beforeEach(() => {
    mockCalls.length = 0;
    mockDeleteAccount.mockResolvedValue({ deleted: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('SUPPRESSION-COMPTE-1 · supprimer son compte ferme la session comme une déconnexion', async () => {
    const { alert, result } = await answerConfirmation('destructive');

    expect(mockCalls).toEqual(['deleteAccount', 'logout']);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(result.current.isDeletingAccount).toBe(false);
  });

  it('SUPPRESSION-COMPTE-1 · une suppression refusée s’affiche et garde la session', async () => {
    mockDeleteAccount.mockRejectedValue(makeAppError({ kind: 'Network' }));

    const { alert } = await answerConfirmation('destructive');

    expect(mockCalls).toEqual(['deleteAccount']);
    expect(alert).toHaveBeenLastCalledWith(
      'common.error',
      'Network unavailable. Check your connection and try again.',
    );
  });

  it('SUPPRESSION-COMPTE-1 · annuler ne supprime rien et ne déconnecte pas', async () => {
    await answerConfirmation('cancel');

    expect(mockCalls).toEqual([]);
  });
});
