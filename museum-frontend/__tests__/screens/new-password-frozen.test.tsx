import type { ComponentType } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderPage, setParams } from '../helpers/secondary-pages.setup';
import { makeAppError } from '../helpers/factories';

const mockChange = jest.fn();
const mockReset = jest.fn();
jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: {
    changePassword: (...args: unknown[]) => mockChange(...args),
    resetPassword: (...args: unknown[]) => mockReset(...args),
  },
}));
jest.mock('@/shared/observability/errorReporting', () => ({ reportError: jest.fn() }));

import ChangePasswordScreen from '@/app/(stack)/change-password';
import ResetPasswordScreen from '@/app/(stack)/reset-password';
import { getErrorMessage } from '@/shared/lib/errors';

const PAGES: [string, ComponentType, jest.Mock, unknown][] = [
  ['change_password', ChangePasswordScreen, mockChange, 'ancien-mot'],
  ['reset_password', ResetPasswordScreen, mockReset, 'jeton'],
];

const submit = (page: string, password: string, confirmation: string) => {
  const current = screen.queryByLabelText(`${page}.current`);
  if (current) fireEvent.changeText(current, 'ancien-mot');
  fireEvent.changeText(screen.getByLabelText(`${page}.new`), password);
  fireEvent.changeText(screen.getByLabelText(`${page}.confirm`), confirmation);
  fireEvent.press(screen.getByLabelText(`${page}.submit`));
};

describe.each(PAGES)('BLO-1 · %s', (page, Page, send, proof) => {
  beforeEach(() => {
    jest.clearAllMocks();
    send.mockResolvedValue(undefined);
    setParams({ token: 'jeton' });
    renderPage(Page);
  });

  it.each([
    ['7 caractères', '1234567', '1234567', 'error_short', 'error_mismatch'],
    ['7 caractères mal confirmés', '1234567', '7654321', 'error_short', 'error_mismatch'],
    ['une confirmation différente', '12345678', '87654321', 'error_mismatch', 'error_short'],
  ])('BLO-1 · %s : un seul message, aucun appel', async (_name, password, again, said, unsaid) => {
    submit(page, password, again);
    await waitFor(() => {
      expect(screen.getByText(`${page}.${said}`)).toBeTruthy();
    });
    expect(screen.queryByText(`${page}.${unsaid}`)).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['8 caractères', '12345678', '12345678'],
    ['129 caractères, dont 128 gardés', 'p'.repeat(129), 'p'.repeat(128)],
  ])('BLO-1 · %s : un appel', async (_name, typed, sent) => {
    submit(page, typed, typed);
    await waitFor(() => {
      expect(send.mock.calls).toEqual([[proof, sent]]);
    });
  });
});

describe('BLO-1 · refus du serveur', () => {
  const refusal = makeAppError({ kind: 'Unauthorized', status: 401 });

  it('BLO-1 · le changement garde le message du serveur', async () => {
    mockChange.mockRejectedValue(refusal);
    renderPage(ChangePasswordScreen);
    submit('change_password', '12345678', '12345678');
    await waitFor(() => {
      expect(screen.getByText(getErrorMessage(refusal))).toBeTruthy();
    });
  });

  it('BLO-1 · la réinitialisation garde son message, sans écran de succès', async () => {
    mockReset.mockRejectedValue(refusal);
    setParams({ token: 'jeton' });
    renderPage(ResetPasswordScreen);
    submit('reset_password', '12345678', '12345678');
    await waitFor(() => {
      expect(screen.getByText('reset_password.error')).toBeTruthy();
    });
    expect(screen.queryByText('reset_password.success')).toBeNull();
  });
});
