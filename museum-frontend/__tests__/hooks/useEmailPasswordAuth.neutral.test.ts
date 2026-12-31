import '@/__tests__/helpers/test-utils';
import { createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { renderHookWithQueryClient } from '@/__tests__/helpers/data/renderWithQueryClient';
import { makeAppError, makeAuthTokens } from '@/__tests__/helpers/factories';
import { speakAppLanguage } from '@/__tests__/helpers/real-i18n';

const mockLogin = jest.fn();
const mockRegister = jest.fn();
const mockChangePassword = jest.fn();
const mockChangeEmail = jest.fn();
jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: {
    login: (...args: unknown[]) => mockLogin(...args),
    register: (...args: unknown[]) => mockRegister(...args),
    changePassword: (...args: unknown[]) => mockChangePassword(...args),
    changeEmail: (...args: unknown[]) => mockChangeEmail(...args),
  },
}));

import ChangeEmailScreen from '@/app/(stack)/change-email';
import ChangePasswordScreen from '@/app/(stack)/change-password';
import { useEmailPasswordAuth } from '@/features/auth/application/useEmailPasswordAuth';

const REFUSED = makeAppError({ kind: 'Unauthorized', code: 'INVALID_CREDENTIALS' });

const LANGUAGES = {
  fr: [
    'Consultez vos e-mails pour continuer.',
    'E-mail ou mot de passe incorrect, ou e-mail pas encore confirmé.',
  ],
  en: ['Check your email to continue.', 'Wrong email or password, or email not confirmed yet.'],
  es: [
    'Consulta tu correo para continuar.',
    'Correo o contraseña incorrectos, o correo aún sin confirmar.',
  ],
  de: [
    'Prüfen Sie Ihre E-Mails, um fortzufahren.',
    'E-Mail oder Passwort falsch, oder E-Mail noch nicht bestätigt.',
  ],
  it: [
    'Controlla la tua email per continuare.',
    'Email o password errati, oppure email non ancora confermata.',
  ],
  ja: [
    '続けるにはメールをご確認ください。',
    'メールアドレスまたはパスワードが正しくないか、メールアドレスがまだ確認されていません。',
  ],
  zh: ['请查看您的邮箱以继续。', '邮箱或密码错误，或邮箱尚未验证。'],
  ar: [
    'تحقق من بريدك الإلكتروني للمتابعة.',
    'البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم يتم تأكيد البريد بعد.',
  ],
} as const;

const openAuth = () => {
  const loginWithSession = jest.fn().mockResolvedValue(undefined);
  const onRegistrationComplete = jest.fn();
  const { result } = renderHookWithQueryClient(() =>
    useEmailPasswordAuth({
      getValues: () => ({
        email: 'visiteur@test.com',
        password: 'Secret-2027!',
        firstname: 'Ada',
        lastname: 'Rossi',
        dateOfBirth: '1990-05-15',
      }),
      loginWithSession,
      onRegistrationComplete,
    }),
  );
  return { result, loginWithSession, onRegistrationComplete };
};

describe('MESSAGE-CONNEXION-1 · l’app ne dit jamais si un e-mail a un compte', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRegister.mockResolvedValue({ email: 'visiteur@test.com' });
    mockLogin.mockResolvedValue(makeAuthTokens());
  });

  it.each(Object.entries(LANGUAGES))(
    '%s : un seul message après l’inscription, un seul après une connexion refusée',
    async (language, [registered, refused]) => {
      speakAppLanguage(language as keyof typeof LANGUAGES);
      const { result, loginWithSession, onRegistrationComplete } = openAuth();

      await act(() => result.current.handleRegister());
      expect(result.current.infoMessage).toBe(registered);
      expect(onRegistrationComplete).toHaveBeenCalledTimes(1);
      expect(mockLogin).not.toHaveBeenCalled();
      expect(loginWithSession).not.toHaveBeenCalled();

      mockLogin.mockRejectedValue(REFUSED);
      await act(() => result.current.handleLogin().catch(() => undefined));
      expect(result.current.errorMessage).toBe(refused);
      expect(result.current.infoMessage).toBeNull();
    },
  );

  it('mot de passe actuel faux sur « changer de mot de passe » : le mot de passe est en cause', async () => {
    speakAppLanguage('fr');
    mockChangePassword.mockRejectedValue(REFUSED);
    render(createElement(ChangePasswordScreen));
    fireEvent.changeText(screen.getByLabelText('Mot de passe actuel'), 'faux');
    fireEvent.changeText(screen.getByLabelText('Nouveau mot de passe'), 'Secret-2028!');
    fireEvent.changeText(
      screen.getByLabelText('Confirmer le nouveau mot de passe'),
      'Secret-2028!',
    );
    fireEvent.press(screen.getByLabelText('Mettre à jour le mot de passe'));
    expect(await screen.findByText('Mot de passe incorrect')).toBeTruthy();
  });

  it('mot de passe actuel faux sur « changer d’e-mail » : le mot de passe est en cause', async () => {
    speakAppLanguage('fr');
    mockChangeEmail.mockRejectedValue(REFUSED);
    render(createElement(ChangeEmailScreen));
    fireEvent.changeText(screen.getByLabelText('Nouvelle adresse email'), 'nouveau@test.com');
    fireEvent.changeText(screen.getByLabelText('Mot de passe actuel'), 'faux');
    fireEvent.press(screen.getByLabelText('Envoyer la vérification'));
    expect(await screen.findByText('Mot de passe incorrect')).toBeTruthy();
  });
});
